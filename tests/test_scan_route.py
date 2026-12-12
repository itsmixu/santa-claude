from tests.test_owner import make_client


def test_unknown_user_rejected_before_any_scan(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch)
    from app import db, main
    monkeypatch.setattr(main, "user_exists", lambda u: False)
    monkeypatch.setattr(main, "start_scan", lambda u: (_ for _ in ()).throw(AssertionError("scan started")))
    r = c.post("/scan", data={"username": "no-such-elf"}, headers={"Accept": "application/json"})
    assert r.status_code == 422 and r.json() == {"ok": False, "error": "No GitHub user called @no-such-elf."}
    r = c.post("/scan", data={"username": "no-such-elf"}, follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"].startswith("/?error=No+GitHub+user")
    assert db.get_scan("no-such-elf") is None
    r = c.post("/scan", data={"username": "bad name!"}, headers={"Accept": "application/json"})
    assert r.status_code == 422 and r.json()["error"] == "That isn't a GitHub username."


def test_existing_or_unreachable_user_accepted(tmp_path, monkeypatch):
    c = make_client(tmp_path, monkeypatch)
    from app import main
    started = []
    monkeypatch.setattr(main, "start_scan", started.append)
    for answer in (True, None):  # None: GitHub slow or down, so the scan decides
        monkeypatch.setattr(main, "user_exists", lambda u, a=answer: a)
        r = c.post("/scan", data={"username": f"elf-{answer}"}, headers={"Accept": "application/json"})
        assert r.status_code == 200 and r.json() == {"ok": True, "url": f"/u/elf-{str(answer).lower()}"}
    monkeypatch.setattr(main, "user_exists", lambda u: (_ for _ in ()).throw(AssertionError("looked up")))
    assert c.post("/scan", data={"username": "live-demo"}, headers={"Accept": "application/json"}).json()["ok"]
    assert started == ["elf-True", "elf-None", "live-demo"]
