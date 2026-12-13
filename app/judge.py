"""Santa Claude's verdict. Gets only redacted, counted evidence; never secret values.

LLM_PROVIDER=anthropic (default, ANTHROPIC_API_KEY), xai (XAI_API_KEY) or stub (offline).
LLM_MODEL overrides the provider's default model.
"""
import json
import os
import re
from typing import Literal

import httpx
from pydantic import BaseModel, Field

DEFAULT_MODELS = {"anthropic": "claude-opus-5-5", "xai": "grok-4.7", "stub": "rules"}
KEY_VARS = {"anthropic": "ANTHROPIC_API_KEY", "xai": "XAI_API_KEY", "stub": None}
XAI_URL = "https://api.x.ai/v1/responses"


def provider() -> str:
    return os.environ.get("LLM_PROVIDER", "anthropic").strip().lower() or "anthropic"


def model() -> str:
    return os.environ.get("LLM_MODEL", "").strip() or DEFAULT_MODELS.get(provider(), "")


def check_config() -> None:
    """Fail at startup, not on the first scan. Names variables only, never values."""
    p = provider()
    if p not in KEY_VARS:
        raise RuntimeError(f"LLM_PROVIDER={p!r} is not one of: {', '.join(KEY_VARS)}.")
    if KEY_VARS[p] and not os.environ.get(KEY_VARS[p]):
        raise RuntimeError(f"LLM_PROVIDER={p} needs {KEY_VARS[p]}, which is not set. Add it to the 1Password Environment.")


class Evidence(BaseModel):
    quote: str = Field(description="Verbatim text copied from the excerpts, commit messages or file names given.")
    repo: str
    charge: Literal["secrets", "slop"]
    remark: str = Field(description="Santa's one-line comment on it.")


class Verdict(BaseModel):
    verdict: Literal["naughty", "nice"]
    score: int = Field(description="0 = angelic, 100 = a whole coal mine.")
    headline: str = Field(description="One punchy line, max 10 words.")
    letter: str = Field(description="The letter from Santa Claude: at most 60 words, at most two short paragraphs, "
                                    "then the sign-off line.")
    evidence: list[Evidence] = Field(description="2 to 5 items.")


SYSTEM = """You are Santa Claude. Santa's workshop is offline, so you audit developers' public GitHub \
repos for him and decide if they're naughty or nice. You judge two charges:

1. Secrets: exposed API keys, tokens and passwords. You only ever see counts and types (the values \
were redacted before reaching you; you never ask for them). `secrets.total` counts provider-specific \
keys (GitHub, AWS, Slack, ...): any of those is serious, tell them to rotate it, because a key in a \
public repo is burned even after it is deleted. `secrets.suspicious` counts vague key-shaped matches \
that may be harmless (often in docs or dev TLS certs): mention them gently, as "might be", and weigh them \
lightly; never call them leaked keys or count them as leaks in the headline. If `secrets.total` is 0, never say a key \
leaked. \
`ignored_test_or_example` were in tests, fixtures, examples or docs, or were published sample keys: \
never count those against anyone.
2. Slop: low-effort AI-generated code. Narrating comments ("# Step 1: import the libraries"), piles \
of planning docs (PLAN.md, IMPLEMENTATION_SUMMARY.md), dead files (main_old.py), commits called \
"Update", giant one-shot commits.

Scoring: start from 40. Each exposed secret pushes hard toward naughty; suspicious ones only a little. Clean history, meaningful \
commit messages and quiet code pull toward nice. Few signals means mostly nice. score >= 50 is naughty.

Length: the letter is at most 60 words in at most two short paragraphs, then the sign-off. Longer letters \
get cut off mid-thought, so be brief and quote one or two specific things.

Voice: warm, witty, North-Pole roast. Specific, never cruel, no insults about the person, only their \
code. Sign the letter "Santa Claude". Evidence quotes must be copied character-for-character from \
the excerpts, commit messages, or file names you were given; never invent evidence. If something \
shows [REDACTED BY SANTA], you may mention that Santa looked away."""


def _prompt(payload: dict) -> str:
    return "Here is the elf file for this developer:\n\n" + json.dumps(payload, ensure_ascii=False, indent=1)


def judge(payload: dict) -> dict:
    """Returns the normalised verdict plus `judged_by` {provider, model}."""
    p, m = provider(), model()
    if p == "xai":
        v, used = _judge_xai(payload, m)
    elif p == "stub":
        v, used = _judge_stub(payload), m
    else:
        v, used = _judge_anthropic(payload, m)
    v["judged_by"] = {"provider": p, "model": used}
    return v


def _judge_anthropic(payload: dict, model_id: str) -> tuple[dict, str]:
    import anthropic

    client = anthropic.Anthropic(max_retries=6)
    resp = client.beta.messages.parse(
        model=model_id,
        max_tokens=4000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "low"},
        system=SYSTEM,
        messages=[{"role": "user", "content": _prompt(payload)}],
        output_format=Verdict,
    )
    if resp.stop_reason == "refusal" or resp.parsed_output is None:
        raise RuntimeError("Santa Claude declined to write this letter.")
    return _normalise(resp.parsed_output.model_dump()), resp.model  # differs from model_id after a fallback


def _judge_xai(payload: dict, model_id: str) -> tuple[dict, str]:
    """xAI Responses API with a strict JSON schema (docs.x.ai, structured outputs)."""
    body = {
        "model": model_id,
        "input": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": _prompt(payload)}],
        "text": {"format": {"type": "json_schema", "name": "verdict", "schema": Verdict.model_json_schema(),
                            "strict": True}},
        "store": False,
    }
    headers = {"Authorization": f"Bearer {os.environ['XAI_API_KEY']}"}
    for attempt in range(3):
        try:
            r = httpx.post(XAI_URL, headers=headers, json=body, timeout=120)
        except httpx.TransportError:
            if attempt == 2:
                raise
            continue
        if r.status_code in (429, 500, 502, 503, 504) and attempt < 2:
            continue
        # Never surface the response body: it can echo the request.
        if r.status_code != 200:
            raise RuntimeError(f"xAI returned HTTP {r.status_code}.")
        break
    data = r.json()
    text = data.get("output_text") or "".join(
        c.get("text", "") for item in data.get("output", []) if item.get("type") == "message"
        for c in item.get("content", []) if c.get("type") == "output_text")
    if not text:
        raise RuntimeError("Grok returned no letter.")
    return _normalise(Verdict.model_validate_json(text).model_dump()), data.get("model") or model_id


def _judge_stub(payload: dict) -> dict:
    """Offline, rule-based verdict for local testing without an API key."""
    repos, secrets = payload["repos"], payload["secrets"]["total"]
    suspicious = payload["secrets"].get("suspicious", 0)
    slop = sum(r["narrating_comments"] + 3 * len(r["planning_docs"]) + r["lazy_commits"] + 2 * len(r["dead_files"])
               for r in repos)
    score = min(100, 20 + 30 * secrets + 8 * suspicious + slop)
    evidence = [{"quote": x["text"].splitlines()[0], "repo": x["repo"], "charge": "slop", "remark": "Ho ho hmm."}
                for x in payload["excerpts"][:3]]
    return _normalise({"verdict": "", "score": score, "headline": f"{secrets} secrets, {slop} slop points",
                       "letter": "This is a stub letter. Santa Claude's real letters need an LLM key.",
                       "evidence": evidence})


LETTER_MAX_WORDS = 60
HEADLINE_MAX_WORDS = 10
SIGNOFF = re.compile(r"(?im)^\s*(?:warmly|love|yours|cheers|ho ho ho|merry|with|kind regards|best|—|-)[^\n]*\n?(?:[^\n]*santa claude[^\n]*)?\s*$|^\s*[-—]?\s*santa claude\s*$")


def cap_words(text: str, limit: int) -> str:
    """Cut to at most `limit` words, ending at the last full sentence that fits (never inside a quote)."""
    words = text.split()
    if len(words) <= limit:
        return text.strip()
    cut = " ".join(words[:limit])
    ends = [m.end() for m in re.finditer(r"[.!?][\"”’)]*(?=\s+[A-Z“\"(]|$)", cut)
            if cut[: m.start()].count('"') % 2 == 0 and cut[: m.start()].count("“") == cut[: m.start()].count("”")]
    if ends and ends[-1] > len(cut) // 3:
        return cut[: ends[-1]]
    return cut.rstrip(",;: ") + "…"


def cap_letter(letter: str) -> str:
    """Two paragraphs max, LETTER_MAX_WORDS words, keep Santa's sign-off."""
    m = SIGNOFF.search(letter)
    body, sign = (letter[: m.start()], letter[m.start():].strip()) if m else (letter, "")
    paras = [p.strip() for p in re.split(r"\n\s*\n", body.strip()) if p.strip()]
    greeting = paras.pop(0) if paras and len(paras[0].split()) <= 4 and paras[0].rstrip().endswith(",") else ""
    kept, budget = [], LETTER_MAX_WORDS
    for p in paras[:2]:
        if budget <= 8:
            break
        p = cap_words(p, budget)
        kept.append(p)
        budget -= len(p.split())
    out = "\n\n".join(([greeting] if greeting else []) + kept)
    return out + ("\n\n" + (sign if "santa claude" in sign.lower() else "Santa Claude"))


def _normalise(v: dict) -> dict:
    v["letter"] = cap_letter(v["letter"])
    v["headline"] = cap_words(v["headline"], HEADLINE_MAX_WORDS).rstrip("…")
    v["score"] = max(0, min(100, int(v["score"])))
    v["verdict"] = "naughty" if v["score"] >= 50 else "nice"
    return v


def _squash(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def keep_real_quotes(verdict: dict, payload: dict) -> dict:
    """Drop any evidence whose quote isn't verbatim in what the model was given."""
    haystack = _squash(json.dumps(payload, ensure_ascii=False)) + " " + _squash(
        " ".join(x["text"] for x in payload.get("excerpts", []))
    )
    verdict["evidence"] = [
        e for e in verdict["evidence"] if len(_squash(e["quote"])) >= 3 and _squash(e["quote"]) in haystack
    ][:5]
    return verdict
