import asyncio
import logging
import secrets
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode

from fastapi import FastAPI, Form, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from starlette.concurrency import run_in_threadpool
from starlette.middleware.sessions import SessionMiddleware

from . import auth, card, db, demo, fixprompt, judge, share
from .redact import SecretLeak
from .scan import USERNAME_RE, ScanError, scan_user, user_exists

log = logging.getLogger("santa")
HERE = Path(__file__).resolve().parent
MAX_ACTIVE_SCANS = 12  # threads; the heavy clone+gitleaks part is further limited in scan.HEAVY_SLOTS
QUEUE_CAP = 40

app = FastAPI(title="Santa Claude's Naughty List")
app.add_middleware(SessionMiddleware, secret_key=auth.session_secret(), session_cookie="santa_session",
                   max_age=3600, same_site="lax", https_only=not auth.MOCK)
app.mount("/static", StaticFiles(directory=HERE / "static"), name="static")
templates = Jinja2Templates(directory=HERE / "templates")
templates.env.filters["s10"] = db.score10
_pool = ThreadPoolExecutor(max_workers=MAX_ACTIVE_SCANS, thread_name_prefix="scan")
_tasks: set[asyncio.Task] = set()
# One thread for card rendering so image work never competes with more than one scan slot.
_card_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="card")


def start_scan(username: str) -> None:
    task = asyncio.create_task(scan_job(username))
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)


@app.on_event("startup")
async def startup() -> None:
    judge.check_config()
    db.init()
    # Scans in flight when the server last stopped would otherwise sit on "pending" forever.
    for username in db.pending_usernames():
        db.queue_scan(username)
        start_scan(username)


def render(request: Request, name: str, **ctx) -> HTMLResponse:
    return templates.TemplateResponse(request, name, {"counters": db.counters(), "owner_enabled": auth.ENABLED,
                                                      "signed_in": request.session.get("login"), "public_url": auth.PUBLIC_URL,
                                                      **ctx})


def run_scan(username: str) -> None:
    try:
        out = scan_user(username, on_stage=lambda s: db.set_stage(username, s))
        if out.pop("model_saw_secret"):
            db.bump("secrets_seen")
            raise SecretLeak("the model repeated a secret")
        db.save_result(username, verdict=out["result"]["verdict"], score=out["result"]["score"], **out)
    except ScanError as e:
        db.set_error(username, str(e))
    except SecretLeak:
        db.set_error(username, "The scan stopped because a secret almost reached the AI. Nothing leaked.")
    except Exception:
        log.exception("scan failed for %s", username)
        db.set_error(username, "Something went wrong on our side. Try again in a moment.")


async def scan_job(username: str) -> None:
    await asyncio.get_running_loop().run_in_executor(_pool, run_scan, username)


@app.api_route("/", methods=["GET", "HEAD"], response_class=HTMLResponse)
def index(request: Request, error: str | None = None, busy: bool = False):
    return render(request, "index.html", error=error, busy=busy, board=db.leaderboard(5))


BUSY_MESSAGE = "Too busy. Try again in a minute."


@app.post("/scan")
async def scan(request: Request, username: str = Form(...)):
    # fetch() callers send Accept: application/json and get {ok, url} or {ok: false, error}; forms get redirects.
    wants_json = "application/json" in request.headers.get("accept", "")

    def reject(msg: str, status: int = 422, busy: bool = False):
        if wants_json:
            return JSONResponse({"ok": False, "error": msg}, status_code=status)
        return RedirectResponse("/?busy=1" if busy else "/?" + urlencode({"error": msg}), status_code=303)

    username = username.strip().lstrip("@").removeprefix("https://github.com/").strip("/")
    if not USERNAME_RE.match(username):
        return reject("That isn't a GitHub username.")
    existing = db.get_scan(username)
    known = demo.is_demo(username) or (existing and existing["status"] != "error")
    if not known and await run_in_threadpool(user_exists, username) is False:
        return reject(f"No GitHub user called @{username}.")
    if not db.is_fresh(existing):
        if db.active_count() >= QUEUE_CAP:
            return reject(BUSY_MESSAGE, 503, busy=True)
        db.queue_scan(username)
        start_scan(username)
    url = f"/u/{username.lower()}"
    return JSONResponse({"ok": True, "url": url}) if wants_json else RedirectResponse(url, status_code=303)


@app.get("/u/{username}.json")
def scan_json(username: str):
    """Same data the verdict page renders; already redacted and guarded at write time."""
    s = db.get_scan(username)
    if not s:
        return JSONResponse({"state": "unknown"}, status_code=404)
    return {
        "state": s["status"],
        "progress": s["stage"],
        "error": s["error"],
        "username": s["username"],
        "display_name": s["display_name"],
        "avatar_url": s["avatar_url"],
        "verdict": s["verdict"],
        "score": s["score"],
        "score10": db.score10(s["score"]) if s["score"] is not None else None,
        "secrets_found": s["secrets_found"],
        "repos_scanned": s["repos_scanned"],
        "result": s["result"],
        "counters": db.counters(),
    }


@app.api_route("/u/{username}/card.png", methods=["GET", "HEAD"])
async def card_png(username: str):
    s = db.get_scan(username)
    if not s or s["status"] != "done":
        return Response(status_code=404)
    path = await asyncio.get_running_loop().run_in_executor(
        _card_pool, card.cached_card, s, db.counters()["secrets_seen"])
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "public, max-age=300"})


@app.api_route("/u/{username}", methods=["GET", "HEAD"], response_class=HTMLResponse)
def verdict_page(request: Request, username: str):
    s = db.get_scan(username)
    if not s:
        return RedirectResponse("/", status_code=303)
    if s["status"] in ("queued", "running"):
        return render(request, "pending.html", scan=s)
    if s["status"] == "error":
        return render(request, "error.html", scan=s)
    return render(request, "verdict.html", scan=s, r=s["result"], ranked=db.ranked(8, s["username"]),
                  share=share.share_info(s, request.session.get("login")))


@app.get("/u/{username}/owner", response_class=HTMLResponse)
def owner_view(request: Request, username: str):
    """Exact finding locations and the fix prompt, only for the signed-in owner of this username."""
    if not auth.ENABLED:
        return RedirectResponse(f"/u/{username.lower()}", status_code=303)
    login = request.session.get("login")
    if not login:
        return RedirectResponse(f"/auth/github/login?user={username.lower()}", status_code=303)
    s = db.get_scan(username)
    is_demo = demo.is_demo(username)
    # The planted demo has no GitHub owner, so any signed-in user may open it. Real accounts stay strict.
    if login != username.lower() and not is_demo:
        return render(request, "owner_denied.html", username=username.lower(), login=login)
    if not s or s["status"] != "done":
        return RedirectResponse(f"/u/{username.lower()}", status_code=303)
    findings = fixprompt.group(username.lower(), db.private_findings(username))
    prompt = fixprompt.build_prompt(username.lower(), findings, (s["result"] or {}).get("repos"))
    return render(request, "owner.html", scan=s, findings=findings, prompt=prompt, demo_report=is_demo)


@app.get("/auth/github/login")
def github_login(request: Request, user: str = ""):
    if not auth.ENABLED or not USERNAME_RE.match(user):
        return RedirectResponse("/", status_code=303)
    state = secrets.token_urlsafe(24)
    request.session["oauth_state"], request.session["oauth_next"] = state, user.lower()
    if auth.MOCK:
        as_login = request.query_params.get("as", user)
        return RedirectResponse(f"/auth/github/callback?code=mock:{as_login}&state={state}", status_code=303)
    return RedirectResponse(auth.authorize_url(state), status_code=303)


@app.get("/auth/github/callback")
async def github_callback(request: Request, code: str = "", state: str = ""):
    expected, user = request.session.pop("oauth_state", None), request.session.pop("oauth_next", "")
    if not auth.ENABLED or not code or not expected or not secrets.compare_digest(state, expected):
        return RedirectResponse("/", status_code=303)
    login = await asyncio.to_thread(auth.login_for_code, code)
    if not login:
        return RedirectResponse("/?error=GitHub+sign-in+didn't+work.+Try+again.", status_code=303)
    request.session["login"] = login.lower()
    return RedirectResponse(f"/u/{user}/owner" if USERNAME_RE.match(user) else "/", status_code=303)


@app.post("/auth/logout")
def logout(request: Request):
    request.session.clear()
    return RedirectResponse("/", status_code=303)


@app.get("/leaderboard", response_class=HTMLResponse)
def leaderboard(request: Request):
    return render(request, "leaderboard.html", board=db.leaderboard())


@app.get("/api/leaderboard")
def api_leaderboard(limit: int = 10, user: str = ""):
    """entries: rank 1 = naughtiest. me: the given user's row and rank even outside the top `limit`."""
    data = db.ranked(max(1, min(limit, 100)), user if USERNAME_RE.match(user) else None)
    return {**data, "counters": db.counters(), **db.leaderboard()}


@app.get("/og/landing.jpg")
def og_landing():
    return FileResponse(HERE / "og" / "landing.jpg", media_type="image/jpeg",
                        headers={"Cache-Control": "public, max-age=86400"})


@app.get("/demo/avatar.png")
def demo_avatar():
    return FileResponse(demo.AVATAR, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})


@app.get("/healthz")
def healthz():
    return {"ok": True}
