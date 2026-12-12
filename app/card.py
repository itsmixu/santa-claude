"""Share card: a 1200x630 PNG of a public verdict, in the Records Dept. look (docs/design.md).

Public data only (verdict, score, headline, counts). Rendered off the event loop and cached per verdict.
"""
import io
import os
from pathlib import Path

import httpx
from PIL import Image, ImageDraw, ImageFont, ImageOps

from .redact import Vault, clean_obj

FONTS = Path(__file__).resolve().parent / "fonts"
TYPE = str(FONTS / "SpecialElite-Regular.ttf")
BODY = str(FONTS / "CourierPrime-Regular.ttf")
BODY_BOLD = str(FONTS / "CourierPrime-Bold.ttf")
BODY_ITALIC = str(FONTS / "CourierPrime-Italic.ttf")
STENCIL = str(FONTS / "StardosStencil-Bold.ttf")

W, H = 1200, 630
CARD = "#F6F0DE"
INK = "#1F1B16"
CARBON = "#5B4B8A"
STAMP = "#B8261E"
NICE = "#1F6F78"
RULE = (127, 163, 196)
BRASS = "#B08D57"
WOOD = "#2A2018"
MANILA = "#E8D9B0"

CARD_VERSION = 3  # bump when the layout changes so cached PNGs are redrawn
CACHE_DIR = Path(os.environ.get("SANTA_CARDS", Path(os.environ.get("SANTA_DB", "data/santa.db")).parent / "cards"))


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def text_w(draw: ImageDraw.ImageDraw, text: str, f) -> float:
    return draw.textlength(text, font=f)


def wrap(draw, text: str, f, max_w: int) -> list[str]:
    lines, cur = [], ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if text_w(draw, trial, f) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def fit(draw, text: str, path: str, max_w: int, size: int, min_size: int, max_lines: int = 1):
    """Largest size where `text` fits in max_lines; at min size, the last line gets an ellipsis."""
    for s in range(size, min_size - 1, -2):
        f = font(path, s)
        lines = wrap(draw, text, f, max_w)
        if len(lines) <= max_lines and all(text_w(draw, ln, f) <= max_w for ln in lines):
            return f, lines
    f = font(path, min_size)
    lines = wrap(draw, text, f, max_w)
    # Whatever doesn't fit goes onto the last line, which is then cut with an ellipsis.
    lines = lines[: max_lines - 1] + [" ".join(lines[max_lines - 1:])]
    last = lines[-1]
    while last and text_w(draw, last + "…", f) > max_w:
        last = last[:-1]
    lines[-1] = last.rstrip() + "…"
    return f, lines


def avatar_image(url: str, name: str, size: int) -> Image.Image:
    from . import demo
    if url == demo.AVATAR_PATH:
        return ImageOps.fit(Image.open(demo.AVATAR).convert("RGB"), (size, size), Image.LANCZOS)
    if url:
        try:
            sep = "&" if "?" in url else "?"
            r = httpx.get(f"{url}{sep}s={size * 2}", timeout=4, follow_redirects=True)
            if r.status_code == 200:
                img = Image.open(io.BytesIO(r.content)).convert("RGB")
                return ImageOps.fit(img, (size, size), Image.LANCZOS)
        except Exception:
            pass
    img = Image.new("RGB", (size, size), CARBON)
    d = ImageDraw.Draw(img)
    initial = (name.strip() or "?")[0].upper()
    f = font(TYPE, int(size * 0.55))
    d.text((size / 2, size / 2), initial, font=f, fill=MANILA, anchor="mm")
    return img


def stamp(word: str, color: str) -> Image.Image:
    """Stencil word in a 6px border, rotated -9 degrees, ~88% opacity."""
    f = font(STENCIL, 64)
    tmp = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    tw = int(text_w(tmp, word, f))
    pad_x, pad_y = 26, 14
    w, h = tw + pad_x * 2, 64 + pad_y * 2
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rgba = ImageColor_rgba(color, 225)
    d.rectangle([3, 3, w - 4, h - 4], outline=rgba, width=6)
    d.text((w / 2, h / 2 + 3), word, font=f, fill=rgba, anchor="mm")
    return img.rotate(9, expand=True, resample=Image.BICUBIC)  # PIL rotates counter-clockwise: -9deg in CSS terms


def ImageColor_rgba(hex_color: str, alpha: int) -> tuple:
    hex_color = hex_color.lstrip("#")
    return tuple(int(hex_color[i:i + 2], 16) for i in (0, 2, 4)) + (alpha,)


def public_fields(scan: dict) -> dict:
    r = scan.get("result") or {}
    fields = {
        "display_name": scan.get("display_name") or scan["username"],
        "username": scan["username"],
        "verdict": scan.get("verdict") or r.get("verdict") or "nice",
        "score": int(scan.get("score") or r.get("score") or 0),
        "headline": r.get("headline", ""),
        "exposed": int((r.get("secrets") or {}).get("total", 0)),
        "repos": len(r.get("repo_names") or []),
        "repos_total": r.get("repos_total") or len(r.get("repo_names") or []),
        "demo": bool(r.get("demo")),
    }
    # Same outbound guard as everything else that leaves the process.
    return clean_obj(Vault(), fields)


def render(scan: dict, secrets_seen: int = 0) -> bytes:
    p = public_fields(scan)
    naughty = p["verdict"] == "naughty"
    accent = STAMP if naughty else NICE

    img = Image.new("RGB", (W, H), WOOD)
    d = ImageDraw.Draw(img)
    # The index card, with a soft shadow and a darker bottom edge.
    m = 28
    d.rectangle([m + 8, m + 10, W - m + 8, H - m + 10], fill="#1A140F")
    d.rectangle([m, m, W - m, H - m], fill=CARD)
    d.line([m, H - m, W - m, H - m], fill="#D9CFB4", width=2)

    lines = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lines)
    for y in range(m + 106, H - m - 8, 28):
        ld.line([m + 16, y, W - m - 16, y], fill=RULE + (128,), width=1)
    img.paste(lines, (0, 0), lines)
    d = ImageDraw.Draw(img)

    # Title line with the red rule under it.
    d.text((m + 40, m + 22), "Santa Claude's Naughty List", font=font(TYPE, 40), fill=INK)
    kicker = font(BODY_BOLD, 18)
    kt = "LIVE DEMO · PLANTED REPO, FAKE KEYS" if p["demo"] else "NORTH POLE RECORDS DEPT."
    d.text((W - m - 40 - text_w(d, kt, kicker), m + 40), kt, font=kicker, fill=STAMP if p["demo"] else CARBON)
    d.line([m + 16, m + 78, W - m - 16, m + 78], fill=STAMP, width=3)

    # Avatar.
    av_size, av_x, av_y = 190, m + 40, m + 112
    d.rectangle([av_x - 3, av_y - 3, av_x + av_size + 2, av_y + av_size + 2], fill=INK)
    img.paste(avatar_image(scan.get("avatar_url", ""), p["display_name"], av_size), (av_x, av_y))

    # Name and handle.
    col_x = av_x + av_size + 40
    col_w = W - m - 40 - col_x
    name_f, name_lines = fit(d, p["display_name"], TYPE, col_w - 230, 52, 30, 1)
    d.text((col_x, av_y - 4), name_lines[0], font=name_f, fill=INK)
    handle_f, handle_lines = fit(d, "@" + p["username"], BODY, col_w - 230, 30, 20, 1)
    d.text((col_x, av_y + 62), handle_lines[0], font=handle_f, fill=CARBON)

    # Verdict word and score.
    word = "NAUGHTY" if naughty else "NICE"
    vf = font(STENCIL, 124)
    d.text((col_x - 4, av_y + 104), word, font=vf, fill=accent)
    score_x = col_x + text_w(d, word, vf) + 28
    sf = font(STENCIL, 54)
    d.text((score_x + 2, av_y + 146), "NAUGHTINESS", font=font(BODY_BOLD, 18), fill=CARBON)
    d.text((score_x, av_y + 168), f"{p['score']}/100", font=sf, fill=INK)

    # Headline: wraps to two lines, shrinking before it would ever overflow.
    if p["headline"]:
        hf, hl = fit(d, f"“{p['headline']}”", BODY_ITALIC, W - m - 40 - (m + 40), 36, 24, 2)
        y = av_y + av_size + 52
        for ln in hl:
            d.text((m + 40, y), ln, font=hf, fill=INK)
            y += int(hf.size * 1.25)

    # Counts, then footer.
    counts = font(BODY_BOLD, 26)
    secrets_txt = f"{p['exposed']} exposed secret{'s' if p['exposed'] != 1 else ''}"
    repos_txt = (f"{p['repos']} of {p['repos_total']} repos read" if p["repos_total"] > p["repos"]
                 else f"{p['repos']} repo{'s' if p['repos'] != 1 else ''} read")
    y_counts = H - m - 112
    d.text((m + 40, y_counts), secrets_txt, font=counts, fill=STAMP if p["exposed"] else INK)
    d.text((m + 40 + text_w(d, secrets_txt, counts) + 20, y_counts), "·  " + repos_txt, font=counts, fill=INK)

    plate_f = font(BODY_BOLD, 20)
    plate_txt = f"Secrets Santa saw: {secrets_seen}"
    pw = text_w(d, plate_txt, plate_f) + 32
    px, py = W - m - 40 - pw, H - m - 66
    url_f, url_l = fit(d, f"verycoolproject.com/u/{p['username']}", BODY, int(px - (m + 40) - 24), 26, 16, 1)
    d.text((m + 40, H - m - 58 + (26 - url_f.size) // 2), url_l[0], font=url_f, fill=CARBON)
    d.rectangle([px, py, px + pw, py + 40], fill=BRASS)
    d.text((px + 16, py + 20), plate_txt, font=plate_f, fill=INK, anchor="lm")

    # GIFT / COAL stamp, top right.
    st = stamp("COAL" if naughty else "GIFT", accent)
    img.paste(st, (W - m - 60 - st.width, m + 98), st)

    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    return out.getvalue()


def cached_card(scan: dict, secrets_seen: int) -> Path:
    """One file per verdict: a rescan changes finished_at, so it gets a fresh image."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / f"{scan['username']}-{int(scan.get('finished_at') or 0)}-{secrets_seen}-v{CARD_VERSION}.png"
    if not path.exists():
        for old in CACHE_DIR.glob(f"{scan['username']}-*.png"):
            old.unlink(missing_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(render(scan, secrets_seen))
        tmp.replace(path)
    return path
