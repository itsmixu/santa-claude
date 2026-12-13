"""Share text and links for a verdict. Absolute URLs always use PUBLIC_URL (the Cloudflare domain)."""
from urllib.parse import urlencode

from . import demo
from .db import score10
from .auth import PUBLIC_URL


def share_info(scan: dict, viewer: str | None) -> dict:
    user = scan["username"]
    r = scan.get("result") or {}
    word = "NAUGHTY" if scan.get("verdict") == "naughty" else "NICE"
    score, headline = scan.get("score") or 0, (r.get("headline") or "").strip().rstrip(".")
    url = f"{PUBLIC_URL}/u/{user}"  # this page (og:url); the post itself links the landing so friends check themselves
    # The sharer is normally the developer, so the post speaks as them; live-demo isn't anyone's GitHub.
    whose = f"@{user}'s" if demo.is_demo(user) else "my"
    grade = f"{score10(score)}/10" + (" naughty" if word == "NICE" else "")
    post = f"Santa Claude put {whose} GitHub on the {word} list: {grade}."
    if headline:
        post += f' "{headline}"'
    post += " Are you naughty or nice? Find out:"
    from .card import CARD_VERSION
    v = f"{int(scan.get('finished_at') or 0)}{CARD_VERSION}"
    return {
        "text": f"{post} {PUBLIC_URL}",
        "url": url,
        "share_url": PUBLIC_URL,
        "x_url": "https://x.com/intent/post?" + urlencode({"text": post, "url": PUBLIC_URL}),
        "image_path": f"/u/{user}/card.png?v={v}",
        "image_url": f"{PUBLIC_URL}/u/{user}/card.png?v={v}",
        "title": f"@{user} is on the {word} list · Santa Claude",
        "description": (f"{headline}. " if headline else "")
                       + f"Naughtiness {score10(score)}/10, {(r.get('secrets') or {}).get('total', 0)} exposed secrets. "
                         "Are you naughty or nice?",
        "filename": f"santa-claude-{user}.png",
    }
