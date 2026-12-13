# Santa Claude's Naughty List — decisions

Source of truth for what has been decided. The Chief of Staff session keeps this current.
If something here conflicts with a chat message, ask the Chief of Staff.

## The event

- 1Password x Grok Bot "Santa's Agenthon", Sat 12 Dec 2026, San Francisco. Ends 7:00 PM with finalist demos.
- Bar set by the organisers: "useful, unexpected, or funny enough that everyone asks for the link."
- Demo format: "A live demo. One agent. One job. Show us what worked, what surprised you, and how
  your agent helped save the Holidays." No rubric, no named judges, about 750 attendees.
- Research on what wins: `/home/mikohurme/Projects/hackathon prep/reports/What wins AI agent hackathons.md`
- Organisers' starter project (working `op run` + Grok example): `/home/mikohurme/Projects/hackathon prep/santa-elf/`

## The product

**One line:** Santa's workshop is offline, so Santa Claude audits developers for him. Type a GitHub
username and find out if you're naughty or nice.

- **Input:** a GitHub username. Public repos only, no sign-in needed to get a verdict.
- **Two charges:**
  - Security: exposed secrets and risky permissions.
  - Slop: low-effort AI-generated code (narrating comments, dead files, piles of planning docs,
    commits called "Update", and similar).
- **Output:** a verdict letter from Santa Claude quoting evidence from the person's own code, a
  shareable gift-or-coal card, and a place on a live leaderboard for the room.
- **Redemption ("get off the list"), decided by Miko, replaces the pull-request idea:** the owner
  clicks "Sign in with GitHub" (a plain OAuth app that requests no permissions, so nothing is
  installed on their repos and we get no access to them). If the signed-in login matches the scanned
  username, the page shows the full report with exact file locations and one copy-paste prompt for
  their coding agent: rotate the key, move it into a 1Password Environment, switch the code to
  `op run`. Locations only, never secret values. No GitHub App, no pull requests, no email
  verification. Emailing a copy of the report is optional and not in the first version.
- **The character is named Santa Claude.** Miko chose to keep the pun.

## Decided

| Topic | Decision |
|---|---|
| Model for the audit | Target: Grok through the xAI API (sponsor stack). Interim, decided by Miko: no xAI credits yet, so the judge runs on the Claude API (`ANTHROPIC_API_KEY` in the 1Password Environment), with Grok a drop-in swap via `LLM_PROVIDER=xai`. |
| Hosting | Nevia Cloud (nevia.cloud), one computer running site, leaderboard and agent, in the Nevia project `santa-agenthon` (created by Miko). Not Fly. |
| Live site | **https://verycoolproject.com** (Miko's domain, bare domain only; `www` still serves his older project). A Cloudflare Worker, `santa-edge` in `edge/`, proxies it to the Nevia computer `santa` at https://01d8264q022y8pdcmd556c0c1x8.live.nevia.cloud. Staging: computer `santa-spike`. |
| Deploying | Chief of Staff only. App: `OP_ENVIRONMENT_ID=zptjcgjwztbwurxzzp22fnbtee ./deploy.sh santa`. Proxy (rarely): `npx wrangler deploy` in `edge/`. If the `santa` computer is ever recreated its URL changes, and `ORIGIN` in `edge/wrangler.jsonc` must be updated. |
| Hosting fallback | Agent on Miko's laptop under `op run`, if Nevia or the service account fails. |
| 1Password Environment | Name `santa-agenthon`, ID `zptjcgjwztbwurxzzp22fnbtee` (not a secret). Holds `ANTHROPIC_API_KEY` and `GITHUB_TOKEN`. |
| Secrets | All in a 1Password Environment, loaded with `op run --environment`. On the server this uses a 1Password service account scoped to that Environment; its token is the only secret Nevia holds. |
| 1Password | Use as much of their stack as we honestly can. A 1Password rep confirmed service accounts give programmatic vault access and said they like seeing their stack used. |
| Scan depth | A user's few most recent public repos, so a verdict lands in about a minute. |
| Leaked secrets | Never shown or sent to the model in full. Public pages show counts and types only. The exact location goes only to the signed-in owner. |
| Deployments | Chief of Staff only. Bob and Jeff never deploy. |

## Frontend contract (Bob and Jeff)

- Miko wants a 3D landing scene: a workshop on a snowy mountain, the camera flies inside, and the
  UI sits on 3D objects.
- Bob: Jinja pages stay plain semantic HTML that works with no JS. Each UI block carries
  `data-anchor`: `landing-form`, `waiting`, `verdict`, `card`, `leaderboard`. One JSON status route,
  `GET /u/{user}.json` → `{state, progress, verdict...}`.
- Jeff: vendored three.js (no build step) and `world.js` under `app/static/`, lifting the anchored
  blocks onto 3D surfaces as real DOM. Flat page when there is no WebGL or reduced motion is on.
- Deferred until the flat MVP is live: serving all states from one page shell.
- The scene must stay light on phones over venue Wi-Fi, and the username field must work before
  the 3D loads.

## Rules for everyone

- No `.env` files, no secret values in code, logs, prompts or commits. Refer to variable names only.
- One agent, one job. Cut anything that does not serve the two-minute demo.
- Real at the core: the scan and verdict must genuinely work. Seeded data is fine around the edges.
- A screen shows "secrets Santa saw: 0", and it has to be true.

## Open

- MVP is live. `docs/redemption-plan.md` describes the older pull-request flow and is superseded by the Redemption decision above.
- Demo account: the reserved username `live-demo` (decided by Miko, after GitHub blocked creating
  a throwaway account). It never queries GitHub; it runs the real, unchanged pipeline against the
  planted "plantbuddy" repo bundled with the app (fake keys, deliberate slop). Labelled everywhere
  as "a real run on a repo we planted with fake keys", which is also how Miko presents it. Any
  signed-in user may open its owner view; real accounts keep the strict owner check. Never present
  it as a real developer, and never ship a canned verdict.
- Chrome: Miko chose the Gingerbread look, without the top-left title plate. Navigation moves into
  the in-scene UI; the only persistent chrome is the "Secrets Santa saw: 0" counter.
- Demo markers: removed on Miko's call, including the judge note, so the `live-demo` letter reads
  like any other verdict and does not say the keys are fake. The site shows the plain username
  `live-demo`. It is still a real pipeline run on our own planted repo, never a real developer;
  Miko says so out loud in the video. The owner-page banner stays.
- Demo video: Miko records it himself in OBS (screen plus webcam), reading `docs/video-script.md`
  (Tim's). The produced 75 s plan in `docs/video-plan.md` is shelved. Before recording, the Chief
  of Staff clears the cached `live-demo` verdict so the scan runs fresh.
- Which model judges at demo time: Grok if xAI credits arrive, otherwise Claude.
- Visual identity and tone: Jeff and Miko. Result goes in `docs/design.md`.
- Spike on Nevia (per Bob): outbound calls to GitHub, Anthropic, xAI and 1Password work, and a
  detached server survives the exec ending and idle. `op run --environment` with only the service
  account token works (`op` CLI 2.43.0 pinned).
