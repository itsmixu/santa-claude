"""Share text and links for a verdict. Absolute URLs always use PUBLIC_URL (the Cloudflare domain)."""
from urllib.parse import urlencode

from . import demo
from .auth import PUBLIC_URL


def share_info(scan: dict, viewer: str | None) -> dict:
    user = scan["username"]
    r = scan.get("result") or {}
    word = "NAUGHTY" if scan.get("verdict") == "naughty" else "NICE"
    score, headline = scan.get("score") or 0, (r.get("headline") or "").strip().rstrip(".")
    url = f"{PUBLIC_URL}/u/{user}"
    own = viewer == user and not demo.is_demo(user)
    if word == "NICE":
        lead = (f"Santa Claude audited my GitHub and I'm on the NICE list (naughtiness {score}/100)" if own
                else f"Santa Claude audited @{user}'s GitHub: NICE list (naughtiness {score}/100)")
        tail = "Are you naughty or nice?"
    else:
        lead = (f"Santa Claude audited my GitHub and I'm on the NAUGHTY list (naughtiness {score}/100)" if own
                else f"Santa Claude audited @{user}'s GitHub: NAUGHTY list (naughtiness {score}/100)")
        tail = "Check yours before he checks it twice:"
    if demo.is_demo(user):
        lead = f"Live demo: Santa Claude audited a repo we planted with fake keys: {word} list (naughtiness {score}/100)"
    body = f'{lead}: "{headline}".' if headline else f"{lead}."
    post = f"{body} {tail}"
    from .card import CARD_VERSION
    v = f"{int(scan.get('finished_at') or 0)}{CARD_VERSION}"
    return {
        "text": f"{post} {url}",
        "url": url,
        "x_url": "https://x.com/intent/post?" + urlencode({"text": post, "url": url}),
        "image_path": f"/u/{user}/card.png?v={v}",
        "image_url": f"{PUBLIC_URL}/u/{user}/card.png?v={v}",
        "title": f"@{user} is on the {word} list · Santa Claude",
        "description": (f"{demo.DEMO_LABEL} " if demo.is_demo(user) else "")
                       + (f"{headline}. " if headline else "")
                       + f"Naughtiness {score}/100, {(r.get('secrets') or {}).get('total', 0)} exposed secrets. "
                         "Are you naughty or nice?",
        "filename": f"santa-claude-{user}.png",
    }
