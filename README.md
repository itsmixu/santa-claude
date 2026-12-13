# Santa Claude's Naughty List

Live at **https://verycoolproject.com**. Built at the 1Password x Grok Bot "Santa's Agenthon",
San Francisco, 12 December 2026.

![The landing page: snow falling on a night scene with a sign asking Naughty or nice?](docs/landing.gif)

Type a GitHub username. An agent reads that person's 10 most recently pushed public repos and
Santa Claude returns a naughty-or-nice verdict on two charges: exposed secrets and code slop. You
get a short letter quoting your own code, a GIFT or COAL mark, a shareable card and a place on the
room's leaderboard.

If the account is yours, sign in with GitHub (no scopes) to see where the leaks are and copy a fix
prompt for your coding agent: rotate the key, put the new one in a 1Password Environment, and run
with `op run`.

## How secrets are handled

- **The judge never sees a secret.** gitleaks finds them, values are redacted before anything is
  sent to the model, and an outbound guard checks every request. The "Secrets Santa saw" counter
  on the page counts guard failures; it reads 0.
- **Public pages show counts and types only.** Exact locations go to the signed-in owner, and
  values are never shown to anyone.
- **The app has no `.env` file.** Its own keys live in a 1Password Environment and are injected at
  start with `op run --environment <id> -- uvicorn ...`, using a 1Password service account on the
  server.

## Stack

- Python, FastAPI, SQLite, gitleaks, Pillow for the card image.
- Claude as the judge (`LLM_PROVIDER` switches the provider).
- three.js scene for the front end, in `app/static/world/`.
- Hosted on Nevia Cloud; a small Cloudflare Worker in `edge/` puts it on the domain.
- 1Password Environments and a service account for every credential.

## The `live-demo` account

The username `live-demo` runs the real pipeline on a repo we wrote ourselves and bundled with the
app (`app/demo/plantbuddy.bundle`). Its three keys are fake and were planted for the demo. It is
not a real developer.

## Run it

```sh
OP_ENVIRONMENT_ID=<your environment id> ./run-local.sh
```

The Environment needs `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `GITHUB_OAUTH_CLIENT_ID`,
`GITHUB_OAUTH_CLIENT_SECRET` and `SESSION_SECRET`.

## Limits

- Public repos only, the 10 most recent, 30 commits deep.
- The fix is a prompt you run yourself; the app does not open pull requests.
