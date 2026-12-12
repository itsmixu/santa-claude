# MVP plan: Santa Claude's Naughty List

Owner: Bob. Status: **greenlit by Miko; building.** Source of truth stays `docs/decisions.md`.

## Stack

- **Python 3 + FastAPI + Jinja2 templates.** Server-rendered HTML, one `static/style.css`, no JS framework. Jeff can restyle without touching Python.
- **gitleaks** (pinned static binary) for secrets. Deterministic, well known, and better than asking an LLM to spot keys.
- **Judge LLM:** Claude API for now (`claude-opus-5-5`, `ANTHROPIC_API_KEY`), since there are no xAI credits yet. Grok is a drop-in swap with `LLM_PROVIDER=xai` + `XAI_API_KEY`. `LLM_PROVIDER=stub` gives a rule-based offline verdict for testing.
- **SQLite** on the computer's persistent `/data` disk for verdicts and the leaderboard. No managed DB needed.
- **1Password:** `op run --environment <ID> -- uvicorn ...`, using a service account on the server and Miko's own `op` on the laptop.
- **Nevia:** one computer, port `443:8000`, sleep-on-idle **off** (otherwise the server and in-flight scans pause after about 30 s).

## Components

```
app/
  main.py        routes: GET /, POST /scan, GET /u/{user} (status/verdict), GET /leaderboard
  scan.py        pipeline below; runs in a background worker, max 2 scans at once (1 vCPU / 1 GB)
  redact.py      redaction + outbound guard (the "secrets Santa saw" counter)
  judge.py       the Grok call, strict JSON output
  db.py          SQLite: scans, findings (type counts + owner-only location), counters
  templates/     index, pending, verdict, leaderboard  (plain semantic markup, class names only)
  static/        style.css (Jeff's)
deploy.sh        one script, run by the Chief of Staff
spike/           throwaway spike scripts
```

## Scan pipeline (about 30–60 s per user)

1. **List repos**: GitHub API, the user's 3 most recently pushed public non-fork repos, skipping anything over about 50 MB. One API call, authenticated with `GITHUB_TOKEN` (anonymous is 60 req/hour per IP, which a room of 750 would exhaust in minutes).
2. **Clone**: `git clone --depth 30` into a temp dir. Clones don't count against the API rate limit, and 30 commits give us history and commit messages.
3. **Secrets**: `gitleaks git --redact --report-format json` on each clone, history included. We keep only the rule id/type, and the file, line and commit. The location goes in an owner-only column that is never rendered (kept for the post-MVP "get off the list" PR).
4. **Slop signals, computed in code** (real, countable): narrating-comment ratio, planning-doc pile (`PLAN.md`, `TODO*.md`, `*_SUMMARY.md` …), commit messages like "Update"/"fix", dead or duplicate files, giant single commits. Plus up to about 6 short code excerpts chosen as the worst offenders.
5. **Redact**: blank every line gitleaks flagged, then run a second regex pass for key-like strings over everything that will leave the process.
6. **Outbound guard**: every payload bound for Grok, the logs, the DB or a page is checked against the hashes of the secret values found in this scan (held in memory only, never written down) and re-scanned with `gitleaks stdin`. A hit blocks the write and increments `secrets_seen`. **That counter is what the screen shows, so "secrets Santa saw: 0" is true by construction.** Next to it: "secrets found and kept from Santa: N".
7. **Judge**: Grok gets the signal counts, the secret *types and counts*, the redacted excerpts and commit messages. It returns JSON: `verdict` (naughty/nice), `score` 0–100, `letter`, `evidence[]` (quotes). The server drops any quote that isn't a verbatim substring of what we sent, so no hallucinated evidence.
8. **Store and show**: SQLite row, verdict page, leaderboard (auto-refreshes every 5 s). Results are cached per username for 1 h. The clone is deleted.

## Build order

0. **Spike (about 30 min, on a throwaway Nevia computer):** install `op` + gitleaks; `op run --environment` with only `OP_SERVICE_ACCOUNT_TOKEN`; outbound `curl` to 1Password, api.github.com, github.com (clone) and api.x.ai; check that a `setsid nohup` process started via `nevia exec` survives the exec ending, an idle period and a request; check the public URL. Report, then delete the computer.
   - Fallback A: the service account can't use Environments → service account reads a vault via `op://` references passed as process args (no `.env` file). Needs Miko's OK.
   - Fallback B: run on Miko's laptop under `op run` and expose it with a tunnel. Needs Miko's OK.
1. Pipeline as a CLI (`python -m app.scan <user>` prints the verdict JSON), tested on a few real users plus a seeded test repo with a fake key.
2. Redaction + outbound guard + counter, with tests that a planted fake key never reaches the prompt, logs or DB.
3. FastAPI pages + SQLite + leaderboard (plain markup for Jeff).
4. `deploy.sh`: create/update computer → `tar | nevia exec -i` the code to `/data/app` → install deps + pinned gitleaks/op → (re)start the server under `op run`, passing in `-e secrets.OP_SERVICE_ACCOUNT_TOKEN`. Idempotent, so the Chief of Staff runs it once per release. I test it only against the spike computer, never the real one.
5. Hand-off to the Chief of Staff, then iterate with Miko.

## What I need from Miko

- **1Password Environment** for this project (e.g. `santa-claude`) holding `ANTHROPIC_API_KEY` and `GITHUB_TOKEN` (later `XAI_API_KEY`), and its **Environment ID** (an ID, not a secret).
- **GitHub fine-grained token**, public repositories read-only, no other scopes. Into the Environment.
- **1Password service account** with read access to that Environment. Miko stores its token in Nevia **personally**: `op read "<ref>" | nevia secrets OP_SERVICE_ACCOUNT_TOKEN --file -`. I never handle the value.
- **Nevia**: CLI logged in, the workspace to use, and OK to create and delete one throwaway `santa-spike` computer.
- **The greenlight** on this plan.

## Out of the MVP (designed for, not built)

- GitHub sign-in and the "get off the list" PR: the owner-only finding location is already stored for it.
- Shareable gift-or-coal card polish: the verdict page gets a stable URL `/u/{user}`, so a card or OG image slots in later.
- "Risky permissions" half of the security charge (workflow permissions, etc.): secrets only for now.
- Private repos, more than 3 repos, a full history scan, accounts, rate-limit UI beyond a polite "Santa is busy" queue message.

## Pushback on the brief

- None on scope. One addition: a **GitHub token is required** for the MVP, not optional, because of the rate limit.
- Leaderboard shows only usernames that someone actually typed in. We never crawl.

## Spike results (12 Dec)

- Nevia default image: Debian 13, Python 3.13, uv, git, sudo, 2 GB RAM, 20 GB disk; `/home` and `/data` share the persistent disk.
- Outbound to api.github.com, github.com, api.anthropic.com, api.x.ai and 1Password: all OK.
- A `setsid nohup` server started via `nevia exec` survives the exec ending and idle periods; the public URL serves it.
- The CLI has no sleep-on-idle flag; `deploy.sh` sets `always_on` through the API (`nevia auth access-token`).
- `op` 2.43.0 (needed for `--environment`) and gitleaks 8.30.1 install and run. **Still untested:** `op run --environment` with only a service-account token, which is waiting on the token.
- The app runs on the spike with the stub judge, and a full scan works through the public URL.
