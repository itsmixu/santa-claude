import importlib
import os
from pathlib import Path

os.environ.setdefault("GITLEAKS_BIN", str(Path(__file__).resolve().parent.parent / "bin" / "gitleaks"))


def make_client(tmp_path, monkeypatch, **env):
    monkeypatch.setenv("SANTA_DB", str(tmp_path / "t.db"))
    monkeypatch.setenv("LLM_PROVIDER", "stub")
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
    assert "Sign in to see your full report" not in c.get("/u/victim").text
    r = c.get("/u/victim/owner", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/u/victim"


def test_owner_sees_locations_others_never(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch, GITHUB_OAUTH_MOCK="1")
    assert "Sign in to see your full report" in c.get("/u/victim").text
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


def test_demo_owner_view_open_to_any_signed_in_user_only_for_demo(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch, GITHUB_OAUTH_MOCK="1")
    from app import db
    db.queue_scan("live-demo")
    db.save_result("live-demo", display_name="live-demo", avatar_url="/demo/avatar.png",
                   verdict="naughty", score=92, result={"demo": True, "headline": "h", "letter": "Dear elf, planted keys. Santa Claude", "evidence": [], "secrets": {"total": 1, "by_type": {}}, 
                                                        "repo_names": ["plantbuddy"], "repos": []},
                   secrets_found=1, secrets_kept=1, repos_scanned=1,
                   private_findings=[{"repo": "plantbuddy", "rule": "flyio-access-token", "file": "src/config.py",
                                      "line": 7, "commit": "abc", "kind": "exposed"}])
    c.get("/auth/github/login?user=live-demo&as=stranger")
    r = c.get("/u/live-demo/owner")
    assert "Demo report" in r.text and "src/config.py" in r.text and "github.com/live-demo" not in r.text
    r = c.get("/u/victim/owner")  # the same stranger still can't open a real account
    assert "only open your own report" in r.text and "src/bot.py" not in r.text
    assert "demo-tag" not in c.get("/u/live-demo").text  # no visible badge; the letter itself says the keys are planted


def test_demo_never_calls_github(monkeypatch):
    from app import scan
    monkeypatch.setattr(scan, "github", lambda: (_ for _ in ()).throw(AssertionError("GitHub was called")))
    profile, repos = scan.fetch_profile_and_repos("Live-Demo")
    assert profile["name"] == "live-demo" and repos[0]["name"] == "plantbuddy"


def test_live_demo_is_off_the_leaderboard_except_its_own_view(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch)
    from app import db
    for user, score in (("live-demo", 92), ("real-naughty", 70), ("real-nice", 20)):
        db.queue_scan(user)
        db.save_result(user, display_name=user, avatar_url="", verdict="naughty" if score >= 50 else "nice", score=score,
                       result={"headline": "h", "letter": "l", "evidence": [], "secrets": {"total": 0, "by_type": {}},
                               "repo_names": ["r"], "repos": []},
                       secrets_found=0, secrets_kept=0, repos_scanned=1, private_findings=[])
    d = c.get("/api/leaderboard?user=real-nice").json()
    names = [e["username"] for e in d["entries"]]
    assert "live-demo" not in names and [e["rank"] for e in d["entries"]] == list(range(1, len(names) + 1))
    assert d["me"]["rank"] == names.index("real-nice") + 1
    assert "live-demo" not in [r["username"] for r in d["naughty"] + d["nice"]]
    assert d["totals"]["judged"] == len(names)
    assert "@live-demo" not in c.get("/leaderboard").text
    assert "/u/live-demo" not in c.get("/u/real-nice").text
    own = c.get("/api/leaderboard?user=live-demo").json()
    assert own["entries"][0]["username"] == "live-demo" and own["me"]["rank"] == 1
    assert 'is-me"><span class="rb-rank">1</span><a class="rb-name" href="/u/live-demo"' in c.get("/u/live-demo").text
