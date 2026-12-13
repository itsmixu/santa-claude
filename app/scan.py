"""Scan pipeline: list repos -> shallow clone -> gitleaks -> slop signals -> redact -> judge.

CLI: python -m app.scan <github-username>   (prints the public result as JSON)
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path

import httpx

from . import demo, judge
from .redact import GITLEAKS, SecretLeak, Vault, clean_obj

MAX_REPOS = int(os.environ.get("SANTA_MAX_REPOS", "10"))
MAX_REPO_KB = 50_000          # per repo, from GitHub's size field
TOTAL_REPO_KB = 150_000       # across the repos one scan clones
HEAVY_BUDGET_S = 25           # wall time for clone + gitleaks + slop; repos not done by then are skipped
CLONE_WORKERS = 4
CLONE_DEPTH = 30
USERNAME_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$")

SKIP_DIRS = {".git", "node_modules", "vendor", "dist", "build", ".next", "venv", ".venv", "__pycache__",
             "target", "out", ".cache", "coverage", "third_party", "site-packages"}
CODE_EXT = {".py", ".js", ".ts", ".tsx", ".jsx", ".go", ".rs", ".java", ".kt", ".rb", ".php", ".cs", ".c",
            ".cpp", ".h", ".swift", ".dart", ".sh", ".vue", ".svelte", ".scala", ".lua"}

HASH_COMMENT_EXT = {".py", ".sh", ".rb"}
NARRATING = re.compile(
    r"^\s*(?:#|//|--|\*|/\*)\s*(?:"
    r"step \d+\b|now (?:we|let'?s)\b|let'?s \w+|here we\b|"
    r"this (?:function|method|class) (?:will |is used to |handles |takes |returns )|"
    r"(?:first|next|then|finally),? (?:we|let)\b|import (?:the |necessary|required|all)|"
    r"(?:initialize|initialise|create|define|set up|setup) (?:the|a|an|our|new) |"
    r"(?:loop|iterate) (?:through|over) (?:the|each|all)|check if (?:the|we|a)\b|return the (?:result|value|response)|"
    r"(?:helper )?function to |main function|end of (?:function|file|class|loop)|todo: implement|"
    r"[\u2705\u2728\U0001F680\U0001F389\U0001F525\U0001F4DD\U0001F4A1\u26A1\U0001F6E0]"
    r")",
    re.IGNORECASE,
)
PLANNING_DOC = re.compile(
    r"(?i)(plan|todo|summary|implementation|progress|roadmap|status|notes|changes|fix(es)?|refactor|"
    r"migration|analysis|report|checklist|tasks|architecture|design|spec|prompt|claude|agents?|cursor|gemini)"
    r"[\w\-]*\.md$"
)
DEAD_FILE = re.compile(r"(?i)(_old|_backup|_bak|\.bak$|_copy|copy of|_v\d+\.|_new\.|_final|final_final|"
                       r"test\d+\.|untitled|_temp\.|_tmp\.|\.orig$)")
LAZY_COMMIT = re.compile(r"(?i)^(update|updates|update [\w./-]+|fix|fixes|fixed|wip|changes|commit|test|"
                         r"asdf+|stuff|minor|\.+|-+|initial commit|first commit|add files via upload|"
                         r"create [\w./-]+|delete [\w./-]+)\s*$")
AI_TRAILER = re.compile(r"(?i)(co-authored-by:.*(claude|copilot|cursor|gemini|codex|devin|openai)|"
                        r"generated with \[?(claude|cursor|copilot)|🤖)")


# Clone + gitleaks are the CPU/disk-heavy part on 1 vCPU; the LLM call runs outside this.
HEAVY_SLOTS = threading.BoundedSemaphore(int(os.environ.get("SANTA_HEAVY_SLOTS", "2")))

# Where keys are usually fake on purpose: tests, fixtures, examples, docs.
EXCLUDED_PATH = re.compile(
    r"(?i)(^|/)(tests?|__tests__|spec|specs|fixtures?|mocks?|__mocks__|examples?|samples?|docs?|testdata|demo)(/|$)"
    r"|(^|/)test_[^/]*$|_test\.\w+$|\.(test|spec)\.\w+$|\.(example|sample|template|dist)$"
)
# Published sample credentials from vendor docs.
SAMPLE_VALUES = (
    "AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",  # jwt.io sample token signature
    "sk_test_4eC39HqLyjWDarjtT1zdp7dc", "sk_test_BQokikJOvBiI2HlWgH4olfQ2", "pk_test_TYooMQauvdEDq54NiTphI7jx",
    "xoxb-not-a-real-token", "AIzaSyDdI0hCZtE6vySjMm-WEfRq3CPzqKqqsHI",
)
PLACEHOLDER = re.compile(r"(?i)example|xxxx|your[_-]?|dummy|fake|sample|placeholder|changeme|redacted|insert|replace_?me|<.+>")
# Rules that match "anything key-shaped"; real but vague, so they count less.
VAGUE_RULES = {"generic-api-key", "jwt", "curl-auth-header", "curl-auth-user"}
# Private keys here are usually throwaway TLS/benchmark keys.
SCRATCH_PATH = re.compile(r"(?i)(^|/)(bench|benchmarks?|grpcbench|tmp|temp|scratch|testdata|test-?data|playground|sandbox|"
                          r"certs?|ssl|tls|dev|localhost)(/|$)|(^|/)[^/]*bench[^/]*/|localhost[^/]*$")
# Docs quote keys as examples far more often than they leak them, so docs can't make anyone naughty.
DOC_FILE = re.compile(r"(?i)(^|/)readme[^/]*$|\.(md|markdown|mdx|rst|adoc|asciidoc|txt|ipynb)$")
CERT_FILE = re.compile(r"(?i)\.(crt|cer)$|cert[^/]*\.pem$|\.pem$")


def has_cert_beside(repo_dir: Path, key_file: str) -> bool:
    """A private key next to a certificate is almost always a local dev/self-signed TLS pair."""
    d = (repo_dir / key_file).parent
    try:
        for p in d.iterdir():
            if p.name != Path(key_file).name and CERT_FILE.search(p.name) and p.stat().st_size < 64_000 \
                    and "BEGIN CERTIFICATE" in p.read_text(errors="ignore"):
                return True
    except OSError:
        pass
    return False


def classify(finding: dict) -> str:
    """'ignored' (test/example/sample), 'suspicious' (vague rule) or 'exposed' (provider-specific key)."""
    value = finding.get("Secret", "")
    if EXCLUDED_PATH.search(finding.get("File", "")):
        return "ignored"
    if any(v in value or v in finding.get("Match", "") for v in SAMPLE_VALUES):
        return "ignored"
    if PLACEHOLDER.search(value) or len(set(value)) < 6:
        return "ignored"
    if finding.get("RuleID") in VAGUE_RULES:
        return "suspicious"
    if DOC_FILE.search(finding.get("File", "")):
        return "suspicious"
    if finding.get("RuleID") == "private-key" and (SCRATCH_PATH.search(finding.get("File", ""))
                                                   or finding.get("_cert_beside")):
        return "suspicious"
    return "exposed"


class ScanError(Exception):
    """A user-facing reason the scan could not finish."""


def run(cmd: list[str], cwd: str | None = None, timeout: int = 90) -> subprocess.CompletedProcess:
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout, env=env)


def github() -> httpx.Client:
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "santa-claude-naughty-list"}
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return httpx.Client(base_url="https://api.github.com", headers=headers, timeout=20)


_EXISTS: dict[str, tuple[float, bool]] = {}


def user_exists(username: str) -> bool | None:
    """One quick lookup before queueing. None means GitHub was slow or erred: let the scan decide."""
    key = username.lower()
    hit = _EXISTS.get(key)
    if hit and time.monotonic() - hit[0] < 600:
        return hit[1]
    try:
        with github() as gh:
            r = gh.get(f"/users/{username}", timeout=3)
    except httpx.HTTPError:
        return None
    if r.status_code not in (200, 404):
        return None
    _EXISTS[key] = (time.monotonic(), r.status_code == 200)
    return r.status_code == 200


def fetch_profile_and_repos(username: str) -> tuple[dict, list[dict]]:
    if demo.is_demo(username):  # reserved name: bundled planted repo, never a GitHub lookup
        return dict(demo.PROFILE), [dict(r) for r in demo.REPOS]
    with github() as gh:
        r = gh.get(f"/users/{username}")
        if r.status_code == 404:
            raise ScanError("There's no GitHub user with that name.")
        if r.status_code in (403, 429):
            raise ScanError("GitHub is rate-limiting Santa. Try again in a minute.")
        r.raise_for_status()
        profile = r.json()
        r = gh.get(f"/users/{username}/repos", params={"sort": "pushed", "per_page": 100, "type": "owner"})
        r.raise_for_status()
    picked, total_kb = [], 0
    for x in r.json():
        size = x.get("size", 0)
        if x.get("fork") or x.get("archived") or not 0 < size <= MAX_REPO_KB:
            continue
        if total_kb + size > TOTAL_REPO_KB:
            continue
        picked.append(x)
        total_kb += size
        if len(picked) >= MAX_REPOS:
            break
    return profile, picked


def clone(repo: dict, dest: Path, timeout: float = 120) -> bool:
    proc = run(["git", "clone", "--quiet", "--depth", str(CLONE_DEPTH), "--single-branch",
                repo["clone_url"], str(dest)], timeout=max(1, timeout))
    return proc.returncode == 0


def gitleaks_repo(path: Path, timeout: float = 180) -> list[dict]:
    """Findings with the secret value kept separately; the caller moves values into the Vault."""
    proc = run([GITLEAKS, "git", "--no-banner", "--log-level", "error", "--report-format", "json",
                "--report-path", "-", "--exit-code", "0", str(path)], timeout=max(1, timeout))
    try:
        return json.loads(proc.stdout or "[]")
    except json.JSONDecodeError:
        return []


def walk_files(root: Path):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".")]
        for name in filenames:
            yield Path(dirpath) / name


def slop_signals(root: Path, repo_name: str) -> dict:
    narrating, code_files, code_lines, comment_lines = [], 0, 0, 0
    planning_docs, dead_files, md_count = [], [], 0
    for f in walk_files(root):
        rel = str(f.relative_to(root))
        if f.suffix.lower() == ".md":
            md_count += 1
            if PLANNING_DOC.search(f.name) and f.name.lower() not in ("readme.md", "contributing.md", "license.md"):
                planning_docs.append(rel)
        if DEAD_FILE.search(f.name):
            dead_files.append(rel)
        if f.suffix.lower() not in CODE_EXT:
            continue
        try:
            if f.stat().st_size > 300_000:
                continue
            lines = f.read_text(errors="replace").splitlines()
        except OSError:
            continue
        code_files += 1
        code_lines += len(lines)
        for i, line in enumerate(lines):
            s = line.strip()
            hash_ok = f.suffix.lower() in HASH_COMMENT_EXT
            if s.startswith(("//", "/*", "*")) or (hash_ok and s.startswith("#")):
                comment_lines += 1
            elif not (hash_ok and s.startswith("#")) and s.startswith("#"):
                continue
            if NARRATING.search(line) and len(narrating) < 40:
                ctx = "\n".join(lines[i:i + 3])[:400]
                narrating.append({"repo": repo_name, "file": rel, "line": i + 1, "text": ctx})

    log = run(["git", "log", "--format=%x1e%s%x1f%b", "--shortstat"], cwd=str(root)).stdout
    subjects, lazy, ai_trailers, giant = [], [], 0, 0
    for entry in log.split("\x1e")[1:CLONE_DEPTH + 1]:
        subject, _, rest = entry.partition("\x1f")
        subject = subject.strip()
        subjects.append(subject)
        if LAZY_COMMIT.match(subject):
            lazy.append(subject)
        if AI_TRAILER.search(rest) or AI_TRAILER.search(subject):
            ai_trailers += 1
        m = re.search(r"(\d+) insertions?", rest)
        if m and int(m.group(1)) > 3000:
            giant += 1

    return {
        "repo": repo_name,
        "code_files": code_files,
        "code_lines": code_lines,
        "comment_ratio": round(comment_lines / code_lines, 3) if code_lines else 0,
        "narrating_comments": len(narrating),
        "planning_docs": planning_docs[:15],
        "markdown_files": md_count,
        "dead_files": dead_files[:15],
        "commits_seen": min(len(subjects), CLONE_DEPTH),
        "lazy_commits": len(lazy),
        "ai_attributed_commits": ai_trailers,
        "giant_commits": giant,
        "_narrating_samples": narrating,
        "_commit_subjects": subjects[:CLONE_DEPTH],
    }


def scan_user(username: str, on_stage=lambda s: None) -> dict:
    if not USERNAME_RE.match(username):
        raise ScanError("That isn't a valid GitHub username.")
    vault = Vault()
    try:
        on_stage("Looking you up on GitHub")
        profile, repos = fetch_profile_and_repos(username)
        if not repos:
            raise ScanError("This account has no public repos to check.")

        repo_stats, private_findings = [], []
        on_stage("Waiting in line")
        with HEAVY_SLOTS, tempfile.TemporaryDirectory(prefix="santa-") as tmp:
            on_stage(f"Downloading {len(repos)} repos and checking for secrets")
            deadline = time.monotonic() + HEAVY_BUDGET_S

            def inspect(repo: dict):
                dest = Path(tmp) / repo["name"]
                try:
                    if not clone(repo, dest, deadline - time.monotonic()):
                        return None
                    leaks = gitleaks_repo(dest, deadline - time.monotonic())
                    for f in leaks:
                        if f.get("RuleID") == "private-key":
                            f["_cert_beside"] = has_cert_beside(dest, f.get("File", ""))
                    if time.monotonic() > deadline:
                        return None
                    return repo, leaks, slop_signals(dest, repo["name"])
                except subprocess.TimeoutExpired:
                    return None

            with ThreadPoolExecutor(CLONE_WORKERS) as pool:
                futures = [pool.submit(inspect, r) for r in repos]
                wait(futures, timeout=HEAVY_BUDGET_S + 2)
            results = {f.result()[0]["name"]: f.result() for f in futures if f.done() and f.result()}
            for repo in repos:  # keep most-recent-first order
                if repo["name"] not in results:
                    continue
                _, leaks, stats = results[repo["name"]]
                seen = set()
                for f in leaks:
                    # Ignored findings are still redacted; they just don't count against anyone.
                    vault.add(f.get("Secret", ""))
                    vault.add(f.get("Match", ""))
                    key = (f.get("File"), f.get("StartLine"), f.get("RuleID"))
                    if key in seen:  # the same line found again in older commits
                        continue
                    seen.add(key)
                    private_findings.append({"repo": repo["name"], "rule": f.get("RuleID", "unknown"),
                                             "file": f.get("File", ""), "line": f.get("StartLine", 0),
                                             "commit": f.get("Commit", ""), "kind": classify(f)})
                repo_stats.append(stats)
        if not repo_stats:
            raise ScanError("None of the repos could be downloaded. Try again in a moment.")

        # Distinct leaked values, not one per commit the same key appears in.
        distinct = {(f["repo"], f["rule"], f["file"], f["kind"]) for f in private_findings}
        by_kind = {k: Counter(rule for _, rule, _, kind in distinct if kind == k)
                   for k in ("exposed", "suspicious", "ignored")}
        secrets_found = sum(by_kind["exposed"].values())
        suspicious = sum(by_kind["suspicious"].values())
        excerpts = pick_excerpts(repo_stats)
        evidence_pool = {
            "user": {"login": profile.get("login"), "name": profile.get("name"), "bio": profile.get("bio")},
            "repos": [{**{k: v for k, v in s.items() if not k.startswith("_")},
                       "planning_docs": s["planning_docs"][:5], "dead_files": s["dead_files"][:5]}
                      for s in repo_stats],
            "secrets": {
                "total": secrets_found,
                "by_type": dict(by_kind["exposed"]),
                "suspicious": suspicious,
                "suspicious_by_type": dict(by_kind["suspicious"]),
                "ignored_test_or_example": sum(by_kind["ignored"].values()),
            },
            "excerpts": excerpts,
            "commit_messages": [m for s in repo_stats for m in s["_commit_subjects"][:4]][:30],
        }
        on_stage("Removing secret values before the AI sees anything")
        payload = clean_obj(vault, evidence_pool)

        on_stage("Santa Claude is writing your letter")
        verdict = judge.judge(payload)
        verdict = judge.keep_real_quotes(verdict, payload)
        # The model can only repeat a secret it was shown, so this is the honest "Santa saw it" check.
        model_saw_secret = any(v in json.dumps(verdict, ensure_ascii=False) for v in vault._values)
        result = clean_obj(vault, {
            "verdict": verdict["verdict"],
            "score": verdict["score"],
            "headline": verdict["headline"],
            "letter": verdict["letter"],
            "evidence": verdict["evidence"],
            "judged_by": verdict.get("judged_by"),
            "repos": payload["repos"],
            "secrets": payload["secrets"],
            "repo_names": [s["repo"] for s in repo_stats],
            "repos_total": len(repos),
            **({"demo": True} if demo.is_demo(username) else {}),
        })
        return {
            "display_name": profile.get("name") or profile.get("login") or username,
            "avatar_url": profile.get("avatar_url", ""),
            "result": result,
            "secrets_found": secrets_found,
            "secrets_kept": secrets_found + suspicious,
            "repos_scanned": len(repo_stats),
            "private_findings": private_findings,
            "model_saw_secret": model_saw_secret,
        }
    finally:
        vault.clear()


def pick_excerpts(repo_stats: list[dict], limit: int = 8) -> list[dict]:
    # Round-robin across repos so ten repos don't mean ten times the prompt.
    per_repo = [s["_narrating_samples"] for s in repo_stats]
    samples = [lst[i] for i in range(max((len(x) for x in per_repo), default=0)) for lst in per_repo if i < len(lst)]
    # Spread picks across files so one chatty file doesn't fill the letter.
    seen, picked = set(), []
    for x in samples:
        key = (x["repo"], x["file"])
        if key in seen:
            continue
        seen.add(key)
        picked.append(x)
        if len(picked) >= limit:
            break
    return picked


if __name__ == "__main__":
    user = sys.argv[1] if len(sys.argv) > 1 else "octocat"
    try:
        out = scan_user(user, on_stage=lambda s: print(f"… {s}", file=sys.stderr))
    except (ScanError, SecretLeak) as e:
        sys.exit(f"Scan failed: {e}")
    out.pop("private_findings")
    print(json.dumps(out, indent=2, ensure_ascii=False))
