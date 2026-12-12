import importlib
import os
from pathlib import Path

os.environ.setdefault("GITLEAKS_BIN", str(Path(__file__).resolve().parent.parent / "bin" / "gitleaks"))


def make_client(tmp_path, monkeypatch, **env):
    monkeypatch.setenv("SANTA_DB", str(tmp_path / "t.db"))
    for k in ("GITHUB_OAUTH_CLIENT_ID", "GITHUB_OAUTH_CLIENT_SECRET", "SESSION_SECRET", "GITHUB_OAUTH_MOCK"):
        monkeypatch.delenv(k, raising=False)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    from app import auth, db, main
    for m in (db, auth, main):
        importlib.reload(m)
    from fastapi.testclient import TestClient
    client = TestClient(main.app)
    client.__enter__()
    db.queue_scan("victim")
    db.save_result("victim", display_name="V", avatar_url="", verdict="naughty", score=80,
                   result={"verdict": "naughty", "score": 80, "headline": "h", "letter": "l", "evidence": [],
                           "repos": [{"repo": "bot", "narrating_comments": 3, "planning_docs": ["PLAN.md"],
                                      "dead_files": [], "lazy_commits": 2}],
                           "secrets": {"total": 1, "by_type": {"github-pat": 1}}, "repo_names": ["bot"]},
                   secrets_found=1, secrets_kept=1, repos_scanned=1,
                   private_findings=[{"repo": "bot", "rule": "github-pat", "file": "src/bot.py", "line": 4,
                                      "commit": "abc1234567890", "kind": "exposed"}])
    return client


def test_disabled_without_credentials(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch)
    assert "This is me" not in c.get("/u/victim").text
    r = c.get("/u/victim/owner", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/u/victim"


def test_owner_sees_locations_others_never(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch, GITHUB_OAUTH_MOCK="1")
    assert "This is me" in c.get("/u/victim").text
    assert "src/bot.py" not in c.get("/u/victim").text and "src/bot.py" not in c.get("/u/victim.json").text

    c.get("/auth/github/login?user=victim&as=stranger")
    r = c.get("/u/victim/owner")
    assert "only open your own report" in r.text and "src/bot.py" not in r.text
    assert "src/bot.py" not in c.get("/u/victim.json").text

    c.post("/auth/logout")
    c.get("/auth/github/login?user=victim&as=Victim")
    r = c.get("/u/victim/owner")
    assert "src/bot.py" in r.text and "GITHUB_TOKEN" in r.text and "op run --environment" in r.text
    assert "PLAN.md" in r.text and "Never create or write a .env file" in r.text


def test_callback_rejects_bad_state(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch, GITHUB_OAUTH_MOCK="1")
    c.get("/auth/github/callback?code=mock:victim&state=forged")
    r = c.get("/u/victim/owner", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"].startswith("/auth/github/login")


def test_api_leaderboard_ranks_and_me(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch)
    from app import db
    for i, (u, score) in enumerate([("a", 90), ("b", 10), ("c", 60)]):
        db.queue_scan(u)
        db.save_result(u, display_name=u.upper(), avatar_url="", verdict="naughty" if score >= 50 else "nice",
                       score=score, result={}, secrets_found=0, secrets_kept=0, repos_scanned=1, private_findings=[])
    d = c.get("/api/leaderboard?limit=2&user=b").json()
    assert [(e["rank"], e["username"]) for e in d["entries"]] == [(1, "a"), (2, "victim")]
    assert d["me"]["username"] == "b" and d["me"]["rank"] == 4
    assert d["totals"] == {"judged": 4, "naughty": 3, "nice": 1}
    assert "src/bot.py" not in str(d)
