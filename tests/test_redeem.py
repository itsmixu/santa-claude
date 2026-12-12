import json
import os
import secrets
import string
import subprocess
from pathlib import Path

os.environ.setdefault("GITLEAKS_BIN", str(Path(__file__).resolve().parent.parent / "bin" / "gitleaks"))

from app.redeem import draft  # noqa: E402


def rand(n, a=string.ascii_letters + string.digits):
    return "".join(secrets.choice(a) for _ in range(n))


def test_draft_moves_keys_out_and_never_shows_them(tmp_path):
    gh, test_key = "ghp_" + rand(36), "ghp_" + rand(36)
    (tmp_path / "bot.py").write_text(f'import requests\nGITHUB_TOKEN = "{gh}"\n')
    (tmp_path / "tests").mkdir()
    (tmp_path / "tests" / "test_bot.py").write_text(f'FAKE = "{test_key}"\n')
    subprocess.run("git init -q && git add -A && git -c user.email=a@b -c user.name=a commit -qm x",
                   shell=True, cwd=tmp_path, check=True)
    d = draft(tmp_path)
    assert gh not in json.dumps(d) or gh not in d["diff"] + d["pr"]["body"]
    assert gh not in d["diff"] and gh not in d["pr"]["body"] and gh not in json.dumps(d["files"])
    assert 'os.environ["GITHUB_TOKEN"]' in d["files"]["bot.py"] and "import os" in d["files"]["bot.py"]
    assert "tests/test_bot.py" not in d["files"]
    assert d["files"][".gitignore"] == ".env\n"
    assert (tmp_path / "bot.py").read_text().count(gh) == 1  # nothing written to disk
