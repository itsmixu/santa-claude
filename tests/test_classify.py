import os
import secrets
import string
import subprocess
from pathlib import Path

os.environ.setdefault("GITLEAKS_BIN", str(Path(__file__).resolve().parent.parent / "bin" / "gitleaks"))

from app import scan  # noqa: E402


def rand(n, alphabet=string.ascii_letters + string.digits):
    return "".join(secrets.choice(alphabet) for _ in range(n))


def f(rule, file, secret):
    return {"RuleID": rule, "File": file, "Secret": secret, "Match": secret}


def test_paths_and_samples_are_ignored():
    assert scan.classify(f("github-pat", "tests/fixtures/creds.py", "ghp_" + rand(36))) == "ignored"
    assert scan.classify(f("github-pat", "src/foo.test.ts", "ghp_" + rand(36))) == "ignored"
    assert scan.classify(f("generic-api-key", "examples/config.py", rand(32))) == "ignored"
    assert scan.classify(f("generic-api-key", ".env.example", rand(32))) == "ignored"
    assert scan.classify(f("aws-access-token", "src/app.py", "AKIAIOSFODNN7EXAMPLE")) == "ignored"
    jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
    assert scan.classify(f("jwt", "src/auth.py", jwt)) == "ignored"
    assert scan.classify(f("github-pat", "src/app.py", "ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")) == "ignored"


def test_real_looking_keys_count():
    assert scan.classify(f("github-pat", "src/app.py", "ghp_" + rand(36))) == "exposed"
    assert scan.classify(f("slack-bot-token", "bot.py", "xoxb-" + rand(30))) == "exposed"
    assert scan.classify(f("generic-api-key", "src/app.py", rand(40))) == "suspicious"
    pem = "-----BEGIN PRIVATE KEY-----" + rand(64)
    assert scan.classify(f("private-key", "grpcbench/key.pem", pem)) == "suspicious"
    assert scan.classify(f("private-key", "tmp/x/key.pem", pem)) == "suspicious"
    assert scan.classify(f("private-key", "deploy/prod.pem", pem)) == "exposed"


def test_fixture_repo_end_to_end(tmp_path):
    """A repo full of test/example keys plus one real-looking Slack token."""
    files = {
        "docs/aws.md": "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE\n",
        "tests/fixtures/creds.py": f'TOKEN = "ghp_{rand(36)}"\n',
        "examples/config.py": f'api_key = "{rand(32)}"\n',
        "src/bot.py": f'SLACK = "xoxb-{rand(10, string.digits)}-{rand(12, string.digits)}-{rand(24)}"\n',
    }
    for p, c in files.items():
        (tmp_path / p).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / p).write_text(c)
    subprocess.run("git init -q && git add . && git -c user.email=a@b -c user.name=a commit -qm init",
                   shell=True, cwd=tmp_path, check=True)
    kinds = sorted((x["RuleID"], scan.classify(x)) for x in scan.gitleaks_repo(tmp_path))
    assert ("slack-bot-token", "exposed") in kinds
    assert all(k == "ignored" for r, k in kinds if r != "slack-bot-token")


def test_docs_and_dev_tls_keys_are_at_most_suspicious(tmp_path):
    aws = "AKIA" + rand(16, string.ascii_uppercase + string.digits)
    for path in ("datasette-files-s3/README.md", "docs.rst", "guide/setup.markdown", "README"):
        assert scan.classify(f("aws-access-token", path, aws)) == "suspicious", path
    assert scan.classify(f("aws-access-token", "src/config.py", aws)) == "exposed"
    pem = "-----BEGIN PRIVATE KEY-----" + rand(64)
    for path in ("bundle-vs-unbundle/cert/key.pem", "ssl/server.key", "tls/key.pem", "dev/key.pem", "localhost-key.pem"):
        assert scan.classify(f("private-key", path, pem)) == "suspicious", path
    (tmp_path / "srv").mkdir()
    (tmp_path / "srv" / "server.crt").write_text("-----BEGIN CERTIFICATE-----\nabc\n")
    assert scan.has_cert_beside(tmp_path, "srv/server.key")
    assert not scan.has_cert_beside(tmp_path, "other/server.key")
    assert scan.classify({**f("private-key", "srv/server.key", pem), "_cert_beside": True}) == "suspicious"
