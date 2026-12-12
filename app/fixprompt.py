"""Owner report: group findings by location and build the copy-paste prompt for the owner's coding agent.

Locations and secret types only. Values are never stored, so they can't appear here.
"""
from .demo import is_demo
from .redeem import RULE_NAMES

ROTATE_LINKS = {
    "github": "https://github.com/settings/tokens",
    "aws": "https://console.aws.amazon.com/iam/home#/security_credentials",
    "slack": "https://api.slack.com/apps",
    "stripe": "https://dashboard.stripe.com/apikeys",
    "openai": "https://platform.openai.com/api-keys",
    "anthropic": "https://console.anthropic.com/settings/keys",
    "gcp": "https://console.cloud.google.com/apis/credentials",
}


def env_name(rule: str) -> str:
    special = {"generic-api-key": "API_KEY", "jwt": "JWT_SECRET", "private-key": "PRIVATE_KEY"}
    name = RULE_NAMES.get(rule) or special.get(rule) or rule.upper().replace("-", "_")
    return name if name.endswith(("KEY", "TOKEN", "SECRET", "URL", "PASSWORD", "ID")) else name + "_TOKEN"


def rotate_link(rule: str) -> str | None:
    return next((url for k, url in ROTATE_LINKS.items() if rule.startswith(k)), None)


def group(username: str, rows: list[dict]) -> list[dict]:
    """One entry per (repo, file, rule); a key repeated across commits shows once with every sighting."""
    out: dict[tuple, dict] = {}
    for r in rows:
        key = (r["repo"], r["file"], r["rule"])
        g = out.setdefault(key, {
            "repo": r["repo"], "file": r["file"], "rule": r["rule"], "kind": r["kind"],
            "env": env_name(r["rule"]), "rotate": rotate_link(r["rule"]), "sightings": [],
        })
        sha = r["commit_sha"] or ""
        if any(x["line"] == r["line"] and x["commit"] == sha[:10] for x in g["sightings"]):
            continue
        g["sightings"].append({
            "line": r["line"], "commit": sha[:10],
            # The demo repo exists only as a bundle, so there's nothing on GitHub to link to.
            "url": None if is_demo(username) else
            f"https://github.com/{username}/{r['repo']}/blob/{sha or 'HEAD'}/{r['file']}#L{r['line']}",
        })
    order = {"exposed": 0, "suspicious": 1, "ignored": 2}
    return sorted(out.values(), key=lambda g: (order.get(g["kind"], 3), g["repo"], g["file"]))


def build_prompt(username: str, findings: list[dict], repos: list[dict] | None = None) -> str:
    act = [f for f in findings if f["kind"] != "ignored"]
    lines = [
        "Santa Claude found hardcoded secrets in my public GitHub repos. Help me fix them safely.",
        "",
        "Rules:",
        "- Never print, log, echo or commit any secret value. Refer to secrets by variable name only.",
        "- Never create or write a .env file.",
        "- Secrets come from a 1Password Environment at runtime: `op run --environment <environment-id> -- <command>`.",
        "",
        "Steps for each finding below:",
        "1. Tell me to rotate (revoke and reissue) the key at its provider first. It was public, so it is burned "
        "even after it's removed. Wait for me to confirm.",
        "2. Tell me to store the new value in a 1Password Environment under the variable name given.",
        "3. Replace the hardcoded value in the code with a read of that environment variable "
        "(e.g. os.environ[\"NAME\"] in Python, process.env.NAME in JS/TS, os.Getenv(\"NAME\") in Go).",
        "4. Update the README or run scripts so the app starts with "
        "`op run --environment <environment-id> -- <command>`.",
        "5. If the value only exists in git history now, still rotate it; don't rewrite history unless I ask.",
        "",
        "Findings (location and type only):",
    ]
    if not act:
        lines.append("- None that count. (Anything in tests, examples or docs was ignored.)")
    for f in act:
        where = ", ".join(f"line {s['line']}" + (f" @ {s['commit']}" if s["commit"] else "") for s in f["sightings"][:5])
        tag = "" if f["kind"] == "exposed" else " (suspicious, may be harmless: check before rotating)"
        lines.append(f"- repo `{f['repo']}`, file `{f['file']}` ({where}): {f['rule']} → env var `{f['env']}`{tag}")

    slop = []
    for r in repos or []:
        bits = []
        if r.get("narrating_comments"):
            bits.append(f"{r['narrating_comments']} narrating comments")
        if r.get("planning_docs"):
            bits.append("planning docs: " + ", ".join(r["planning_docs"][:6]))
        if r.get("dead_files"):
            bits.append("dead files: " + ", ".join(r["dead_files"][:6]))
        if r.get("lazy_commits"):
            bits.append(f"{r['lazy_commits']} lazy commit messages")
        if bits:
            slop.append(f"- `{r['repo']}`: " + "; ".join(bits))
    if slop:
        lines += ["", "Optional, after the secrets: tidy the slop Santa noticed.",
                  "Remove comments that only narrate the code, delete or archive stale planning docs and dead files "
                  "(ask me before deleting anything), and use descriptive commit messages from now on.", *slop]
    return "\n".join(lines) + "\n"
