"""Santa Claude's verdict. Gets only redacted, counted evidence; never secret values.

LLM_PROVIDER=anthropic (default, ANTHROPIC_API_KEY) or xai (XAI_API_KEY).
"""
import json
import os
import re
from typing import Literal

import httpx
from pydantic import BaseModel, Field

ANTHROPIC_MODEL = os.environ.get("ANTHROPIC_MODEL", "claude-opus-5-5")
XAI_MODEL = os.environ.get("XAI_MODEL", "grok-4.7")


class Evidence(BaseModel):
    quote: str = Field(description="Verbatim text copied from the excerpts, commit messages or file names given.")
    repo: str
    charge: Literal["secrets", "slop"]
    remark: str = Field(description="Santa's one-line comment on it.")


class Verdict(BaseModel):
    verdict: Literal["naughty", "nice"]
    score: int = Field(description="0 = angelic, 100 = a whole coal mine.")
    headline: str = Field(description="One punchy line, max 12 words.")
    letter: str = Field(description="The letter from Santa Claude, 90-160 words.")
    evidence: list[Evidence] = Field(description="2 to 5 items.")


SYSTEM = """You are Santa Claude. Santa's workshop is offline, so you audit developers' public GitHub \
repos for him and decide if they're naughty or nice. You judge two charges:

1. Secrets: exposed API keys, tokens and passwords. You only ever see counts and types (the values \
were redacted before reaching you; you never ask for them). `secrets.total` counts provider-specific \
keys (GitHub, AWS, Slack, ...): any of those is serious, tell them to rotate it, because a key in a \
public repo is burned even after it is deleted. `secrets.suspicious` counts vague key-shaped matches \
that may be harmless: mention them gently, as "might be", and weigh them lightly. \
`ignored_test_or_example` were in tests, fixtures, examples or docs, or were published sample keys: \
never count those against anyone.
2. Slop: low-effort AI-generated code. Narrating comments ("# Step 1: import the libraries"), piles \
of planning docs (PLAN.md, IMPLEMENTATION_SUMMARY.md), dead files (main_old.py), commits called \
"Update", giant one-shot commits.

Scoring: start from 40. Each exposed secret pushes hard toward naughty; suspicious ones only a little. Clean history, meaningful \
commit messages and quiet code pull toward nice. Few signals means mostly nice. score >= 50 is naughty.

Voice: warm, witty, North-Pole roast. Specific, never cruel, no insults about the person, only their \
code. Sign the letter "Santa Claude". Evidence quotes must be copied character-for-character from \
the excerpts, commit messages, or file names you were given; never invent evidence. If something \
shows [REDACTED BY SANTA], you may mention that Santa looked away."""


def _prompt(payload: dict) -> str:
    return "Here is the elf file for this developer:\n\n" + json.dumps(payload, ensure_ascii=False, indent=1)


def judge(payload: dict) -> dict:
    provider = os.environ.get("LLM_PROVIDER", "anthropic")
    if provider == "xai":
        return _judge_xai(payload)
    if provider == "stub":
        return _judge_stub(payload)
    return _judge_anthropic(payload)


def _judge_anthropic(payload: dict) -> dict:
    import anthropic

    client = anthropic.Anthropic(max_retries=6)
    resp = client.beta.messages.parse(
        model=ANTHROPIC_MODEL,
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
    return _normalise(resp.parsed_output.model_dump())


def _judge_xai(payload: dict) -> dict:
    schema = Verdict.model_json_schema()
    r = httpx.post(
        "https://api.x.ai/v1/chat/completions",
        headers={"Authorization": f"Bearer {os.environ['XAI_API_KEY']}"},
        json={
            "model": XAI_MODEL,
            "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": _prompt(payload)}],
            "response_format": {"type": "json_schema", "json_schema": {"name": "verdict", "schema": schema}},
        },
        timeout=120,
    )
    r.raise_for_status()
    return _normalise(Verdict.model_validate_json(r.json()["choices"][0]["message"]["content"]).model_dump())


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


def _normalise(v: dict) -> dict:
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
