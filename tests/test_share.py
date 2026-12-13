import io
import os

from PIL import Image

from test_owner import make_client


def test_card_png_and_meta_tags(tmp_path, monkeypatch):
    monkeypatch.setenv("SANTA_CARDS", str(tmp_path / "cards"))
    import importlib
    from app import card
    importlib.reload(card)
    c = make_client(tmp_path, monkeypatch)

    r = c.get("/u/victim/card.png")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert Image.open(io.BytesIO(r.content)).size == (1200, 630)
    assert c.head("/u/victim/card.png").status_code == 200
    assert c.get("/u/nobody/card.png").status_code == 404

    assert c.head("/u/victim").status_code == 200
    html = c.get("/u/victim").text
    for tag in ('property="og:image" content="https://verycoolproject.com/u/victim/card.png?v=',
                'name="twitter:card" content="summary_large_image"',
                'property="og:url" content="https://verycoolproject.com/u/victim"',
                "https://x.com/intent/post?", "Download Letter"):
        assert tag in html, tag
    assert "src/bot.py" not in html  # locations stay owner-only


def test_card_cache_follows_rescan(tmp_path, monkeypatch):
    monkeypatch.setenv("SANTA_CARDS", str(tmp_path / "cards"))
    import importlib
    from app import card
    importlib.reload(card)
    scan = {"username": "u", "display_name": "U", "avatar_url": "", "verdict": "nice", "score": 10,
            "finished_at": 100, "result": {"headline": "h", "secrets": {"total": 0}, "repo_names": ["a"]}}
    p1 = card.cached_card(scan, 0)
    p2 = card.cached_card({**scan, "finished_at": 200}, 0)
    assert p1 != p2 and p2.exists() and not p1.exists()


def test_score_out_of_ten():
    from app.db import score10
    assert [score10(s) for s in (92, 5, 0, 100, None)] == ["9.2", "0.5", "0.0", "10.0", "0.0"]


def test_post_text_is_first_person_and_short():
    from app import share
    s = {"username": "jinglebell-dev", "verdict": "nice", "score": 24, "finished_at": 1,
         "result": {"headline": "Tidy commits, one chatty Step 1 comment here", "secrets": {"total": 0}}}
    t = share.share_info(s, None)["text"]
    assert t.startswith('Santa Claude put my GitHub on the NICE list: 2.4/10 naughty. "Tidy commits')
    assert t.endswith("Are you naughty or nice? Find out: https://verycoolproject.com") and len(t) <= 280
    d = share.share_info({**s, "username": "live-demo", "verdict": "naughty", "score": 92}, None)["text"]
    assert d.startswith("Santa Claude put @live-demo's GitHub on the NAUGHTY list: 9.2/10.")


def test_landing_has_link_preview(tmp_path, monkeypatch):
    from tests.test_owner import make_client
    c = make_client(tmp_path, monkeypatch)
    html = c.get("/").text
    assert 'og:image" content="https://verycoolproject.com/og/landing.jpg"' in html and "summary_large_image" in html
    assert c.head("/").status_code == 200
    r = c.get("/og/landing.jpg")
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
