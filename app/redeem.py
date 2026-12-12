"""Draft the "get off the list" fix for a local clone: replace hardcoded keys with env/1Password references.

Writes nothing and calls no network. Prints a masked diff and the PR text.
CLI: python -m app.redeem <path-to-clone> [--file path/in/repo]
"""
import argparse
import difflib
import json
import re
import subprocess
from pathlib import Path

from .redact import GITLEAKS, MASK, SecretLeak, Vault
from .scan import classify

RULE_NAMES = {
    "github-pat": "GITHUB_TOKEN", "github-fine-grained-pat": "GITHUB_TOKEN", "github-oauth": "GITHUB_TOKEN",
    "aws-access-token": "AWS_ACCESS_KEY_ID", "slack-bot-token": "SLACK_BOT_TOKEN",
    "slack-user-token": "SLACK_USER_TOKEN", "slack-webhook-url": "SLACK_WEBHOOK_URL",
    "stripe-access-token": "STRIPE_SECRET_KEY", "openai-api-key": "OPENAI_API_KEY",
    "anthropic-api-key": "ANTHROPIC_API_KEY", "gcp-api-key": "GOOGLE_API_KEY",
}
PY = {".py"}
JS = {".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"}
GO = {".go"}
YAML = {".yml", ".yaml"}
ENVLIKE_RE = re.compile(r"(^|/)\.env(\.[\w.-]+)?$|\.(ini|properties|cfg|conf)$")
GENERIC_LHS = {"key", "token", "secret", "value", "password", "auth", "apikey", "api_key"}


def head_findings(repo: Path) -> list[dict]:
    """gitleaks on the working tree (latest commit), values kept in memory only."""
    proc = subprocess.run(
        [GITLEAKS, "dir", "--no-banner", "--log-level", "error", "--report-format", "json",
         "--report-path", "-", "--exit-code", "0", str(repo)],
        capture_output=True, text=True, timeout=180,
    )
    out = json.loads(proc.stdout or "[]")
    for f in out:
        f["File"] = str(Path(f["File"]).resolve().relative_to(repo.resolve()))
    return out


def var_name(line: str, value: str, rule: str, taken: set[str]) -> str:
    before = line[: line.find(value)]
    m = re.search(r"([A-Za-z_][A-Za-z0-9_]*)['\"]?\s*(?::=|=|:)\s*['\"`]?$", before)
    lhs = m.group(1).upper() if m and m.group(1).lower() not in GENERIC_LHS else ""
    name = RULE_NAMES.get(rule) or lhs or "SECRET"
    base, n = name, 2
    while name in taken:
        name, n = f"{base}_{n}", n + 1
    taken.add(name)
    return name


def replace_literal(line: str, value: str, replacement: str, quoted_only: bool = True) -> str | None:
    """Swap the quoted literal holding `value` for `replacement`; None if the shape isn't recognised."""
    for q in ('"', "'", "`"):
        for m in re.finditer(re.escape(q) + r"([^" + re.escape(q) + r"\n]*)" + re.escape(q), line):
            if value in m.group(1):
                if m.group(1) != value:
                    return None  # key embedded in a larger string (URL, header): too risky to rewrite
                return line[: m.start()] + replacement + line[m.end():]
    if not quoted_only and value in line:
        return line.replace(value, replacement)
    return None


def ensure_import(text: str, ext: str) -> str:
    if ext in PY and not re.search(r"^\s*import os\b|^\s*from os import", text, re.M):
        lines = text.splitlines(keepends=True)
        i = 0
        while i < len(lines) and (lines[i].startswith("#!") or lines[i].startswith("# -*-")):
            i += 1
        return "".join(lines[:i] + ["import os\n"] + lines[i:])
    if ext in GO and '"os"' not in text:
        if re.search(r"^import \($", text, re.M):
            return re.sub(r"^import \($", 'import (\n\t"os"', text, count=1, flags=re.M)
        return re.sub(r"^(package \w+\n)", r'\1\nimport "os"\n', text, count=1, flags=re.M)
    return text


def fix_file(text: str, path: str, findings: list[dict], taken: set[str]) -> tuple[str, list[dict]]:
    ext = Path(path).suffix.lower()
    lines = text.splitlines(keepends=True)
    changes = []
    for f in sorted(findings, key=lambda f: f["StartLine"]):
        i = f["StartLine"] - 1
        if i >= len(lines) or f["Secret"] not in lines[i]:
            changes.append({"rule": f["RuleID"], "line": f["StartLine"], "status": "skipped: multi-line"})
            continue
        line, value = lines[i], f["Secret"]
        name = var_name(line, value, f["RuleID"], taken)
        if ENVLIKE_RE.search(path):
            # A 1Password secret reference; `op run --env-file` resolves it at runtime.
            new = line.replace(value, f"op://Private/{name}/credential")
        elif ext in PY:
            new = replace_literal(line, value, f'os.environ["{name}"]')
        elif ext in JS:
            new = replace_literal(line, value, f"process.env.{name}")
        elif ext in GO:
            new = replace_literal(line, value, f'os.Getenv("{name}")')
        elif ext in YAML:
            new = replace_literal(line, value, f'"${{{name}}}"', quoted_only=False)
        else:
            new = None
        if new is None or value in new:
            changes.append({"rule": f["RuleID"], "line": f["StartLine"], "status": "skipped: unsupported shape"})
            continue
        lines[i] = new
        changes.append({"rule": f["RuleID"], "line": f["StartLine"], "var": name, "status": "fixed"})
    out = "".join(lines)
    if any(c["status"] == "fixed" for c in changes):
        out = ensure_import(out, ext)
    return out, changes


def draft(repo: Path, only_file: str | None = None) -> dict:
    """Everything the approval page needs: masked diff, changed files, PR text. Nothing is written."""
    vault = Vault()
    try:
        findings = [f for f in head_findings(repo)
                    if classify(f) != "ignored" and (only_file is None or f["File"] == only_file)]
        for f in findings:
            vault.add(f["Secret"])
        by_file: dict[str, list[dict]] = {}
        for f in findings:
            by_file.setdefault(f["File"], []).append(f)

        taken: set[str] = set()
        files, changes, diff = {}, [], []
        for path, fs in by_file.items():
            old = (repo / path).read_text()
            new, ch = fix_file(old, path, fs, taken)
            changes += [{"file": path, **c} for c in ch]
            if new == old:
                continue
            if any(v in new for v in vault._values):
                raise SecretLeak(f"fix for {path} still contains a secret; refusing")
            files[path] = new
            diff += difflib.unified_diff(old.splitlines(keepends=True), new.splitlines(keepends=True),
                                         f"a/{path}", f"b/{path}")

        env_vars = sorted({c["var"] for c in changes if c.get("var")})
        if env_vars:
            gi = (repo / ".gitignore").read_text() if (repo / ".gitignore").exists() else ""
            if not re.search(r"^\.env$", gi, re.M):
                new_gi = gi + ("" if gi.endswith("\n") or not gi else "\n") + ".env\n"
                diff += difflib.unified_diff(gi.splitlines(keepends=True), new_gi.splitlines(keepends=True),
                                             "a/.gitignore", "b/.gitignore")
                files[".gitignore"] = new_gi

        masked_diff = vault.mask_known("".join(diff))
        pr = pr_text(env_vars, changes)
        vault.assert_clean(masked_diff + pr["body"])
        return {"files": files, "diff": masked_diff, "changes": changes, "env_vars": env_vars, "pr": pr}
    finally:
        vault.clear()


def pr_text(env_vars: list[str], changes: list[dict]) -> dict:
    fixed = [c for c in changes if c["status"] == "fixed"]
    listing = "\n".join(f"- `{c['file']}` line {c['line']}: {c['rule']} → `{c['var']}`" for c in fixed)
    run_hint = " ".join(f"{v}" for v in env_vars)
    body = f"""Santa Claude found hardcoded secrets in this repo and moved them out of the code.

{listing}

**1. Rotate first.** These keys were public, so treat them as burned even after this merges.

**2. Store the new values in 1Password.** Create a 1Password Environment (Developer → Environments) \
with: {run_hint}

**3. Run with 1Password.** Secrets are injected at runtime and never written to disk:

```sh
op run --environment <your-environment-id> -- <your usual command>
```

Values in `.env`-style files are now `op://` secret references, which `op run --env-file` resolves.

This PR was drafted by Santa Claude and opened only after you approved it. The old values are still \
in git history; rotating them is what makes you safe.
"""
    return {"title": f"Move {len(fixed)} hardcoded secret{'s' if len(fixed) != 1 else ''} to 1Password", "body": body}


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("repo", type=Path)
    ap.add_argument("--file")
    a = ap.parse_args()
    d = draft(a.repo, a.file)
    print("# Changes"); [print(" ", c) for c in d["changes"]]
    print("\n# Diff (values masked)\n" + (d["diff"] or "(none)"))
    print(f"# PR: {d['pr']['title']}\n\n{d['pr']['body']}")
