"""Keeps secret values away from the model, logs, database and pages.

`Vault` holds the values gitleaks found during one scan, in memory only, and is dropped when the
scan ends. Every outbound payload goes through `Vault.clean()`, then `Vault.assert_clean()`.
"""
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

_LOCAL_GITLEAKS = Path(__file__).resolve().parent.parent / "bin" / "gitleaks"
# Env override, else PATH (the server), else the copy run-local.sh downloads into ./bin.
GITLEAKS = os.environ.get("GITLEAKS_BIN") or shutil.which("gitleaks") or str(_LOCAL_GITLEAKS)
MASK = "[REDACTED BY SANTA]"

# A second net for key-shaped strings gitleaks may not have flagged.
PATTERNS = [
    re.compile(r"(?i)\b(?:api[_-]?key|secret|token|passw(?:or)?d|pwd|auth|bearer|private[_-]?key|access[_-]?key)"
               r"\b\s*[:=]\s*['\"]?([^\s'\"`,;]{8,})"),
    re.compile(r"\b(?:sk|pk|rk)[-_](?:live|test|proj|ant)?[-_]?[A-Za-z0-9_\-]{16,}"),
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}"),
    re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}"),
    re.compile(r"\bxox[abpors]-[A-Za-z0-9-]{10,}"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bAIza[0-9A-Za-z_\-]{30,}"),
    re.compile(r"\bxai-[A-Za-z0-9]{20,}"),
    re.compile(r"eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{5,}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)"),
    re.compile(r"\b[a-z][a-z0-9+.-]*://[^\s:/@]+:[^\s@/]{4,}@"),  # credentials in URLs
]


class SecretLeak(Exception):
    """Raised instead of letting a payload carry a secret out of the process."""


def gitleaks_stdin(text: str) -> list[str]:
    """Secret values gitleaks spots in `text`. Values stay in memory."""
    proc = subprocess.run(
        [GITLEAKS, "stdin", "--no-banner", "--log-level", "error", "--report-format", "json",
         "--report-path", "-", "--exit-code", "0"],
        input=text, capture_output=True, text=True, timeout=60,
    )
    try:
        return [f["Secret"] for f in json.loads(proc.stdout or "[]") if f.get("Secret")]
    except json.JSONDecodeError:
        raise SecretLeak("outbound check could not run")


def regex_redact(text: str) -> tuple[str, int]:
    hits = 0
    for pat in PATTERNS:
        def sub(m: re.Match) -> str:
            nonlocal hits
            hits += 1
            if m.groups() and m.group(1):
                return m.group(0).replace(m.group(1), MASK)
            return MASK
        text = pat.sub(sub, text)
    return text, hits


class Vault:
    def __init__(self) -> None:
        self._values: set[str] = set()

    def add(self, value: str) -> None:
        if value and len(value) >= 4:
            self._values.add(value)

    def __len__(self) -> int:
        return len(self._values)

    def mask_known(self, text: str) -> str:
        for v in sorted(self._values, key=len, reverse=True):
            text = text.replace(v, MASK)
        return text

    def clean(self, text: str) -> str:
        text = self.mask_known(text)
        text, _ = regex_redact(text)
        for v in gitleaks_stdin(text):
            self.add(v)
        return self.mask_known(text)

    def leaks(self, text: str) -> bool:
        return any(v in text for v in self._values) or bool(gitleaks_stdin(text))

    def assert_clean(self, text: str) -> None:
        if self.leaks(text):
            raise SecretLeak("payload still carries a secret; refusing to send it")

    def clear(self) -> None:
        self._values.clear()


def clean_obj(vault: Vault, obj):
    """Clean every string inside a JSON-like object, in one gitleaks pass."""
    def walk(o, fn):
        if isinstance(o, str):
            return fn(o)
        if isinstance(o, list):
            return [walk(x, fn) for x in o]
        if isinstance(o, dict):
            return {k: walk(v, fn) for k, v in o.items()}
        return o

    obj = walk(obj, lambda s: regex_redact(vault.mask_known(s))[0])
    for v in gitleaks_stdin(json.dumps(obj, ensure_ascii=False, indent=1)):
        vault.add(v)
    obj = walk(obj, vault.mask_known)
    vault.assert_clean(json.dumps(obj, ensure_ascii=False, indent=1))
    return obj
