"""Admin commands, run on the server:  ~/santa-venv/bin/python -m app.admin forget <user> | list"""
import os
import sys

os.environ.setdefault("SANTA_DB", "/data/santa/santa.db")

from . import db  # noqa: E402

if __name__ == "__main__":
    cmd, *args = sys.argv[1:] or ["help"]
    if cmd == "forget" and args:
        for u in args:
            print(f"{'removed' if db.forget(u) else 'not found'}: {u}")
    elif cmd == "list":
        for r in db.leaderboard(1000)["naughty"]:
            print(f"{r['username']:<30} {r['verdict']:<8} {r['score']:>3}  secrets={r['secrets_found']}")
    else:
        sys.exit(__doc__)
