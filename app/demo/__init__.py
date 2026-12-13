"""The reserved demo account: a real pipeline run against a bundled, planted repo. Never touches GitHub."""
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEMO_USER = "live-demo"
BUNDLE = HERE / "plantbuddy.bundle"
AVATAR = HERE / "avatar.png"
AVATAR_PATH = "/demo/avatar.png"

PROFILE = {
    "login": DEMO_USER,
    "name": DEMO_USER,
    "bio": None,
    "avatar_url": AVATAR_PATH,
}
REPOS = [{"name": "plantbuddy", "clone_url": str(BUNDLE), "size": 100}]

def is_demo(username: str | None) -> bool:
    return (username or "").lower() == DEMO_USER
