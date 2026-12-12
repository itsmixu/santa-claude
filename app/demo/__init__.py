"""The reserved demo account: a real pipeline run against a bundled, planted repo. Never touches GitHub."""
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEMO_USER = "live-demo"
DEMO_LABEL = "Live demo: a real run on a repo we planted with fake keys."
BUNDLE = HERE / "plantbuddy.bundle"
AVATAR = HERE / "avatar.png"
AVATAR_PATH = "/demo/avatar.png"

PROFILE = {
    "login": DEMO_USER,
    "name": "Live Demo",
    "bio": "Live demo for Santa Claude's Naughty List: a real run on a repo we planted with fake keys.",
    "avatar_url": AVATAR_PATH,
}
REPOS = [{"name": "plantbuddy", "clone_url": str(BUNDLE), "size": 100}]

JUDGE_NOTE = ("This is Santa Claude's own planted demo repository. Its keys are FAKE strings planted on purpose, "
              "never valid credentials. Roast it as if it were real, but call the keys planted or fake, "
              "never say someone leaked real credentials.")


def is_demo(username: str | None) -> bool:
    return (username or "").lower() == DEMO_USER
