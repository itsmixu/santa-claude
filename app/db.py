import json
import os
import sqlite3
import threading
import time
from pathlib import Path

from .demo import DEMO_USER

DB_PATH = Path(os.environ.get("SANTA_DB", Path(__file__).resolve().parent.parent / "data" / "santa.db"))
CACHE_SECONDS = 3600

_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS scans (
  username TEXT PRIMARY KEY,
  display_name TEXT,
  avatar_url TEXT,
  status TEXT NOT NULL,            -- queued | running | done | error
  stage TEXT,
  error TEXT,
  verdict TEXT,                    -- naughty | nice
  score INTEGER,                   -- 0 = angel, 100 = coal
  result_json TEXT,                -- public result: letter, evidence, counts (never secret values)
  secrets_found INTEGER DEFAULT 0,
  repos_scanned INTEGER DEFAULT 0,
  requested_at REAL,
  finished_at REAL
);
-- Exact locations, for the signed-in owner only (post-MVP "get off the list"). Never rendered publicly.
CREATE TABLE IF NOT EXISTS findings_private (
  username TEXT, repo TEXT, rule TEXT, file TEXT, line INTEGER, commit_sha TEXT, kind TEXT
);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT OR IGNORE INTO counters VALUES ('secrets_seen', 0), ('secrets_kept', 0), ('scans', 0);
"""


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init() -> None:
    with _lock, connect() as c:
        c.executescript(SCHEMA)
        cols = {r["name"] for r in c.execute("PRAGMA table_info(findings_private)")}
        if "kind" not in cols:
            c.execute("ALTER TABLE findings_private ADD COLUMN kind TEXT")


def get_scan(username: str) -> dict | None:
    with connect() as c:
        row = c.execute("SELECT * FROM scans WHERE username = ?", (username.lower(),)).fetchone()
    if not row:
        return None
    d = dict(row)
    d["result"] = json.loads(d["result_json"]) if d["result_json"] else None
    return d


def is_fresh(scan: dict | None) -> bool:
    if not scan:
        return False
    if scan["status"] in ("queued", "running"):
        return True
    return scan["status"] == "done" and time.time() - (scan["finished_at"] or 0) < CACHE_SECONDS


def queue_scan(username: str) -> None:
    with _lock, connect() as c:
        c.execute(
            """INSERT INTO scans (username, status, stage, requested_at) VALUES (?, 'queued', 'In the queue', ?)
               ON CONFLICT(username) DO UPDATE SET status='queued', stage='In the queue', error=NULL,
               requested_at=excluded.requested_at""",
            (username.lower(), time.time()),
        )


def set_stage(username: str, stage: str, status: str = "running") -> None:
    with _lock, connect() as c:
        c.execute("UPDATE scans SET status=?, stage=? WHERE username=?", (status, stage, username.lower()))


def set_error(username: str, message: str) -> None:
    with _lock, connect() as c:
        c.execute(
            "UPDATE scans SET status='error', error=?, finished_at=? WHERE username=?",
            (message, time.time(), username.lower()),
        )


def score10(score) -> str:
    """Display form of the stored 0-100 score: one decimal out of 10."""
    return f"{(score or 0) / 10:.1f}"


def save_result(username: str, *, display_name: str, avatar_url: str, verdict: str, score: int,
                result: dict, secrets_found: int, secrets_kept: int, repos_scanned: int,
                private_findings: list[dict]) -> None:
    with _lock, connect() as c:
        c.execute(
            """UPDATE scans SET status='done', stage='Done', display_name=?, avatar_url=?, verdict=?, score=?,
               result_json=?, secrets_found=?, repos_scanned=?, finished_at=? WHERE username=?""",
            (display_name, avatar_url, verdict, score, json.dumps(result), secrets_found, repos_scanned,
             time.time(), username.lower()),
        )
        c.execute("DELETE FROM findings_private WHERE username=?", (username.lower(),))
        c.executemany(
            "INSERT INTO findings_private (username, repo, rule, file, line, commit_sha, kind) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [(username.lower(), f["repo"], f["rule"], f["file"], f["line"], f["commit"], f["kind"])
             for f in private_findings],
        )
        c.execute("UPDATE counters SET value = value + 1 WHERE name='scans'")
        c.execute("UPDATE counters SET value = value + ? WHERE name='secrets_kept'", (secrets_kept,))


def bump(name: str, by: int = 1) -> None:
    with _lock, connect() as c:
        c.execute("UPDATE counters SET value = value + ? WHERE name=?", (by, name))


def counters() -> dict:
    with connect() as c:
        return {r["name"]: r["value"] for r in c.execute("SELECT * FROM counters")}


def leaderboard(limit: int = 15) -> dict:
    with connect() as c:
        rows = [dict(r) for r in c.execute(
            "SELECT username, display_name, avatar_url, verdict, score, secrets_found FROM scans "
            "WHERE status='done' AND username != ?", (DEMO_USER,)
        )]
    from .demo import is_demo
    for r in rows:
        r["demo"] = is_demo(r["username"])
        r["score10"] = score10(r["score"])
    naughty = sorted(rows, key=lambda r: -r["score"])[:limit]
    nice = sorted(rows, key=lambda r: r["score"])[:limit]
    return {"naughty": naughty, "nice": nice, "total": len(rows)}


def active_count() -> int:
    with connect() as c:
        return c.execute("SELECT COUNT(*) FROM scans WHERE status IN ('queued', 'running')").fetchone()[0]


def pending_usernames() -> list[str]:
    with connect() as c:
        return [r[0] for r in c.execute("SELECT username FROM scans WHERE status IN ('queued', 'running')")]


def forget(username: str) -> int:
    with _lock, connect() as c:
        n = c.execute("DELETE FROM scans WHERE username=?", (username.lower(),)).rowcount
        c.execute("DELETE FROM findings_private WHERE username=?", (username.lower(),))
        return n


def private_findings(username: str) -> list[dict]:
    """Exact locations, owner-only. Callers must have checked the signed-in login."""
    with connect() as c:
        return [dict(r) for r in c.execute(
            "SELECT repo, rule, file, line, commit_sha, COALESCE(kind, 'exposed') AS kind FROM findings_private "
            "WHERE username=? ORDER BY repo, file, line", (username.lower(),))]


_RANKED = ("SELECT username, display_name, avatar_url, verdict, score, secrets_found FROM scans "
           "WHERE status='done' AND username != ? ORDER BY score DESC, finished_at ASC")


def ranked(limit: int, user: str | None = None) -> dict:
    """Leaderboard ordered naughtiest first (rank 1 = most coal), plus one user's rank if asked.

    The demo account is left out of entries, ranks and totals, except when the demo is the one asking."""
    # "" matches no username, so the demo's own view ranks it among everyone.
    hide = "" if (user or "").lower() == DEMO_USER else DEMO_USER
    with connect() as c:
        rows = [dict(r) for r in c.execute(_RANKED + " LIMIT ?", (hide, limit))]
        totals = dict(c.execute(
            "SELECT COUNT(*) AS judged, COALESCE(SUM(verdict='naughty'), 0) AS naughty, "
            "COALESCE(SUM(verdict='nice'), 0) AS nice FROM scans WHERE status='done' AND username != ?",
            (hide,)).fetchone())
        me = None
        if user:
            r = c.execute("SELECT username, display_name, avatar_url, verdict, score, secrets_found, finished_at "
                          "FROM scans WHERE status='done' AND username=?", (user.lower(),)).fetchone()
            if r:
                me = dict(r)
                me["rank"] = 1 + c.execute(
                    "SELECT COUNT(*) FROM scans WHERE status='done' AND username != ? "
                    "AND (score > ? OR (score = ? AND finished_at < ?))",
                    (hide, me["score"], me["score"], me.pop("finished_at"))).fetchone()[0]
    from .demo import is_demo
    for i, r in enumerate(rows, 1):
        r["rank"] = i
        r["demo"] = is_demo(r["username"])
        r["score10"] = score10(r["score"])
    if me:
        me["demo"] = is_demo(me["username"])
        me["score10"] = score10(me["score"])
    return {"entries": rows, "totals": totals, "me": me}
