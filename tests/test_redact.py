import json
import os
from pathlib import Path

import pytest

os.environ.setdefault("GITLEAKS_BIN", str(Path(__file__).resolve().parent.parent / "bin" / "gitleaks"))

from app import judge, scan  # noqa: E402
from app.redact import MASK, SecretLeak, Vault, clean_obj  # noqa: E402

# Built at runtime so this file itself never holds a key-shaped literal.
import secrets as _s
import string as _str

FAKE_GH = "ghp_" + "".join(_s.choice(_str.ascii_letters + _str.digits) for _ in range(36))
FAKE_AWS = "AKIA" + "".join(_s.choice(_str.ascii_uppercase + _str.digits) for _ in range(16))


def test_known_value_masked_everywhere():
    v = Vault()
    v.add("hunter2-super-secret-value")
    out = clean_obj(v, {"a": ["x hunter2-super-secret-value y"], "b": {"c": "hunter2-super-secret-value"}})
    assert "hunter2" not in json.dumps(out)


def test_regex_and_gitleaks_catch_unknown_keys():
    v = Vault()
    out = clean_obj(v, {"code": f'token = "{FAKE_GH}"\naws = "{FAKE_AWS}"'})
    blob = json.dumps(out)
    assert FAKE_GH not in blob and FAKE_AWS not in blob
    assert MASK in blob


def test_assert_clean_refuses_leaky_payload():
    v = Vault()
    v.add("plantedsecretvalue123")
    with pytest.raises(SecretLeak):
        v.assert_clean("prompt with plantedsecretvalue123 inside")


def test_quotes_must_be_verbatim():
    payload = {"excerpts": [{"text": "# Step 1: import the libraries\nimport os"}], "commit_messages": ["Update"]}
    verdict = {"evidence": [
        {"quote": "# Step 1: import the libraries", "repo": "r", "charge": "slop", "remark": "x"},
        {"quote": "I made this up", "repo": "r", "charge": "slop", "remark": "x"},
    ]}
    kept = judge.keep_real_quotes(verdict, payload)["evidence"]
    assert [e["quote"] for e in kept] == ["# Step 1: import the libraries"]


def test_planted_key_never_reaches_model(tmp_path, monkeypatch):
    """End to end on a local repo: the payload the judge receives must not contain the key."""
    repo = tmp_path / "leaky"
    repo.mkdir()
    (repo / "app.py").write_text(f'# Step 1: set up the client\nGITHUB_TOKEN = "{FAKE_GH}"\nprint("hi")\n')
    (repo / "IMPLEMENTATION_SUMMARY.md").write_text("# summary\n")
    os.system(f"cd {repo} && git init -q && git add . && git -c user.email=a@b -c user.name=a commit -qm Update")

    monkeypatch.setattr(scan, "fetch_profile_and_repos",
                        lambda u: ({"login": u, "name": "Test Elf"}, [{"name": "leaky", "clone_url": str(repo)}]))
    seen = {}

    def fake_judge(payload):
        seen["prompt"] = json.dumps(payload)
        return {"verdict": "naughty", "score": 90, "headline": "Coal", "letter": "Dear elf",
                "evidence": [{"quote": "Update", "repo": "leaky", "charge": "slop", "remark": "lazy"}]}

    monkeypatch.setattr(judge, "judge", fake_judge)
    out = scan.scan_user("testelf")
    assert FAKE_GH not in seen["prompt"]
    assert FAKE_GH not in json.dumps(out["result"])
    assert out["secrets_found"] >= 1
    assert out["result"]["secrets"]["total"] >= 1
    assert out["model_saw_secret"] is False
    stats = out["result"]["repos"][0]
    assert stats["narrating_comments"] >= 1 and stats["planning_docs"] == ["IMPLEMENTATION_SUMMARY.md"]
    assert stats["lazy_commits"] == 1
