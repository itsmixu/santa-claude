# Plan: "Get off the list"

> **Superseded.** Miko chose a simpler flow: sign in with a no-scope GitHub OAuth app, then an owner-only report with exact locations and a copy-paste fix prompt. No GitHub App, no pull requests. See "Redemption" in `docs/decisions.md`. `app/redeem.py` stays only as a source of variable names.

Owner: Bob. Status: **draft, waiting for Miko's greenlight.** Nothing here touches production until then.

## Flow

1. A verdict with exposed or suspicious secrets shows **"Is this you? Get off the list."**
2. **Sign in with GitHub.** We continue only if the signed-in login equals the scanned username. Nobody can redeem someone else.
3. **Owner page** `/u/{user}/redeem`, visible only to that signed-in owner. It lists each finding's **exact location**: repo, file, line, rule, and whether it's still in the latest commit or only in history. The value itself is never shown. The top of the page has a **rotate-first** box with the provider's rotation link (GitHub, AWS, Slack, Stripe, OpenAI…). A key in a public repo is burned even after the PR merges.
4. **Santa drafts the fix**, one finding at a time, only for keys still in the latest commit. History-only keys get "rotate it; a PR can't un-leak history".
   - **The edit is deterministic code, not the model.** We replace the string literal with an environment lookup in the file's language (`os.environ["GITHUB_TOKEN"]`, `process.env.GITHUB_TOKEN`, `os.Getenv(...)`, `${GITHUB_TOKEN}` in YAML). The variable name comes from the assignment or the rule.
   - The model only writes the PR title and body. It sees the masked line, the location and the rule, never the value.
5. **Approval step:** the owner sees the exact diff, with the removed line shown as `[REDACTED BY SANTA]`, plus the PR text. **Nothing is written to GitHub until they click "Open pull request".**
6. **On approval**, using the owner's token:
   - create the branch `santa-claude/remove-hardcoded-key`
   - commit the changed file through the Contents API (no clone, no push)
   - open the PR
   - drop the token
7. **The PR is the 1Password moment.** Its body says:
   1. rotate the key;
   2. save the new one in a 1Password Environment;
   3. run with `op run --environment <your-environment-id> -- <your command>`.

   It also adds a short README snippet with the same command and a `.gitignore` entry for `.env`. On our page, after the PR opens, a strip shows the same three steps with 1Password's own docs links. Santa's letter updates to "Rotated and referenced? You're off the list" once the owner re-scans.

## GitHub permissions (smallest that work)

**GitHub App, installed only on the repos the owner picks**, rather than an OAuth app. An OAuth app's `public_repo` scope would grant write access to *every* public repo they own.

- Repository permissions:
  - Contents: read & write (branch + commit)
  - Pull requests: read & write (open the PR)
  - Metadata: read (mandatory)
- Nothing else: no account permissions, no webhooks, no email.
- "Request user authorization (OAuth) during installation" = on, so install + sign-in is one GitHub screen.
- The user-to-server token lives only in server memory for that session and is discarded after the PR, or after 15 min. It is never stored in the DB or logged.

## Secret hygiene (same rule as the MVP)

- The value is re-found in memory by re-running gitleaks on a fresh clone. It's never read from the DB, which has locations only.
- Before anything is shown or committed, the new file content passes `Vault.assert_clean`: no known value, and a gitleaks stdin check. If it fails, abort.
- Diff shown on screen: removed lines masked. PR text: model-written from masked input, then checked again.

## What I need from Miko

1. **Register a GitHub App** under his account (Settings → Developer settings → GitHub Apps → New):
   - Name: e.g. "Santa Claude"
   - Homepage: `https://verycoolproject.com`
   - Callback URL: `https://verycoolproject.com/auth/github/callback`
   - "Request user authorization (OAuth) during installation": on
   - Webhook: off
   - Permissions: exactly the three above. Installable: any account.
2. **Into the 1Password Environment `santa-agenthon`:**
   - `GITHUB_APP_CLIENT_ID`
   - `GITHUB_APP_CLIENT_SECRET`
   - `SESSION_SECRET` (any random 32+ bytes)

   The app slug/ID isn't secret; send it to me.
3. **A demo repo of his own** with a planted, already-revoked key (e.g. a deleted GitHub PAT in `bot.py`), so the live demo opens a real PR without risk.

## Cut

- No history rewriting (BFG/filter-repo). We say "rotate" instead.
- Only the owner's own repos. No forks, no PRs to repos they don't own, no private repos.
- One finding per PR, only Python, JS/TS, Go, YAML and `.env`-style files. Other languages get location + rotate advice only.
- No rotating keys on the user's behalf and no auto-merge.
- Re-scan after merge is the existing "check again" button, nothing automatic.

## Build order (after greenlight)

1. Diff core as a CLI. **Prototype done:** `python -m app.redeem`, local clone only, no network writes.
2. GitHub App sign-in + owner page (locations, rotate box).
3. Approval page + PR creation, tested on Miko's demo repo from staging (`santa-spike`) only.
4. Hand a commit to the Chief of Staff.
