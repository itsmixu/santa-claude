# Santa Claude's Naughty List

Hackathon project. Read `docs/decisions.md` before doing anything: it is the source of truth.

- Roles: Chief of Staff coordinates and owns all deployments. Bob is technical. Jeff is design.
- Never deploy unless you are the Chief of Staff.
- No `.env` files. Never write, print, log or send secret values to a model. Secrets come from a
  1Password Environment through `op run --environment <id> -- <command>`.
- Bob and Jeff share this folder without worktrees: only touch files in your own area, and commit
  only your own files.
