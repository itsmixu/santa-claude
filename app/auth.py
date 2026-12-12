"""GitHub sign-in, identity only: an OAuth app with no scopes. The token is used once to read the login."""
import os
import secrets
from urllib.parse import urlencode

import httpx

PUBLIC_URL = os.environ.get("PUBLIC_URL", "https://verycoolproject.com").rstrip("/")
CLIENT_ID = os.environ.get("GITHUB_OAUTH_CLIENT_ID", "")
CLIENT_SECRET = os.environ.get("GITHUB_OAUTH_CLIENT_SECRET", "")
SESSION_SECRET = os.environ.get("SESSION_SECRET", "")
# Staging only: skips GitHub and signs in as ?as=<login>. Ignored whenever real OAuth credentials exist.
MOCK = os.environ.get("GITHUB_OAUTH_MOCK") == "1" and not CLIENT_ID

ENABLED = bool(CLIENT_ID and CLIENT_SECRET and SESSION_SECRET) or MOCK
CALLBACK = f"{PUBLIC_URL}/auth/github/callback"


def session_secret() -> str:
    return SESSION_SECRET or secrets.token_urlsafe(32)


def authorize_url(state: str) -> str:
    # No `scope` parameter: GitHub then grants read-only public profile access, nothing else.
    return "https://github.com/login/oauth/authorize?" + urlencode(
        {"client_id": CLIENT_ID, "redirect_uri": CALLBACK, "state": state, "allow_signup": "false"}
    )


def login_for_code(code: str) -> str | None:
    if MOCK:
        return code.removeprefix("mock:") or None
    r = httpx.post(
        "https://github.com/login/oauth/access_token",
        data={"client_id": CLIENT_ID, "client_secret": CLIENT_SECRET, "code": code, "redirect_uri": CALLBACK},
        headers={"Accept": "application/json"}, timeout=15,
    )
    token = r.json().get("access_token") if r.status_code == 200 else None
    if not token:
        return None
    u = httpx.get("https://api.github.com/user", timeout=15,
                  headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    del token
    return u.json().get("login") if u.status_code == 200 else None
