import asyncio
import logging
from pathlib import Path

from fastapi import FastAPI, Form, Request
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from . import db
from .redact import SecretLeak
from .scan import USERNAME_RE, ScanError, scan_user

log = logging.getLogger("santa")
HERE = Path(__file__).resolve().parent
MAX_CONCURRENT_SCANS = 2

app = FastAPI(title="Santa Claude's Naughty List")
app.mount("/static", StaticFiles(directory=HERE / "static"), name="static")
templates = Jinja2Templates(directory=HERE / "templates")
_slots = asyncio.Semaphore(MAX_CONCURRENT_SCANS)
_tasks: set[asyncio.Task] = set()


@app.on_event("startup")
def startup() -> None:
    db.init()


def render(request: Request, name: str, **ctx) -> HTMLResponse:
    return templates.TemplateResponse(request, name, {"counters": db.counters(), **ctx})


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
        db.set_error(username, "Santa caught a secret at the door and stopped the scan. Nothing leaked.")
    except Exception:
        log.exception("scan failed for %s", username)
        db.set_error(username, "Santa's sleigh hit a snag. Try again in a moment.")


async def scan_job(username: str) -> None:
    async with _slots:
        db.set_stage(username, "Starting")
        await asyncio.to_thread(run_scan, username)


@app.get("/", response_class=HTMLResponse)
def index(request: Request, error: str | None = None):
    return render(request, "index.html", error=error, board=db.leaderboard(5))


@app.post("/scan")
async def scan(username: str = Form(...)):
    username = username.strip().lstrip("@").removeprefix("https://github.com/").strip("/")
    if not USERNAME_RE.match(username):
        return RedirectResponse("/?error=That+isn't+a+GitHub+username.", status_code=303)
    if not db.is_fresh(db.get_scan(username)):
        db.queue_scan(username)
        task = asyncio.create_task(scan_job(username))
        _tasks.add(task)
        task.add_done_callback(_tasks.discard)
    return RedirectResponse(f"/u/{username.lower()}", status_code=303)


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
        "secrets_found": s["secrets_found"],
        "repos_scanned": s["repos_scanned"],
        "result": s["result"],
        "counters": db.counters(),
    }


@app.get("/u/{username}", response_class=HTMLResponse)
def verdict_page(request: Request, username: str):
    s = db.get_scan(username)
    if not s:
        return RedirectResponse("/", status_code=303)
    if s["status"] in ("queued", "running"):
        return render(request, "pending.html", scan=s)
    if s["status"] == "error":
        return render(request, "error.html", scan=s)
    return render(request, "verdict.html", scan=s, r=s["result"])


@app.get("/leaderboard", response_class=HTMLResponse)
def leaderboard(request: Request):
    return render(request, "leaderboard.html", board=db.leaderboard())


@app.get("/api/leaderboard")
def api_leaderboard():
    return {**db.leaderboard(), "counters": db.counters()}


@app.get("/healthz")
def healthz():
    return {"ok": True}
