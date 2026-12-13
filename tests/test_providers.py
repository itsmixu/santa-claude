import json
import subprocess

import httpx
import pytest

from app import demo, judge, scan

GOOD = {"verdict": "naughty", "score": 92, "headline": "Three keys and a Step 1",
        "letter": "Dear elf,\n\nRotate the keys.\n\nSanta Claude", "evidence": []}


def fake_xai(calls, replies):
    def post(url, headers=None, json=None, timeout=None):
        calls.append({"url": url, "headers": headers, "json": json})
        status, body = replies.pop(0)
        return httpx.Response(status, json=body, request=httpx.Request("POST", url))
    return post


def responses_body(obj, model="grok-4.7"):
    return {"model": model, "output": [{"type": "message", "content": [{"type": "output_text", "text": json.dumps(obj)}]}]}


def test_xai_request_shape_and_judged_by(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "xai")
    monkeypatch.setenv("XAI_API_KEY", "test-key-not-real")
    monkeypatch.delenv("LLM_MODEL", raising=False)
    calls = []
    monkeypatch.setattr(judge.httpx, "post", fake_xai(calls, [(503, {}), (200, responses_body(GOOD))]))
    v = judge.judge({"repos": [], "secrets": {"total": 3}})
    assert len(calls) == 2  # retried once after a 503
    c = calls[-1]
    assert c["url"] == "https://api.x.ai/v1/responses"
    assert c["headers"]["Authorization"] == "Bearer test-key-not-real"
    assert c["json"]["model"] == "grok-4.7"
    fmt = c["json"]["text"]["format"]
    assert fmt["type"] == "json_schema" and fmt["strict"] is True and set(fmt["schema"]["required"]) >= {"verdict", "score", "letter"}
    assert c["json"]["input"][0] == {"role": "system", "content": judge.SYSTEM}
    assert v["verdict"] == "naughty" and v["score"] == 92
    assert v["judged_by"] == {"provider": "xai", "model": "grok-4.7"}


def test_llm_model_override_and_errors_hide_body(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "xai")
    monkeypatch.setenv("XAI_API_KEY", "test-key-not-real")
    monkeypatch.setenv("LLM_MODEL", "grok-4.6")
    calls = []
    monkeypatch.setattr(judge.httpx, "post", fake_xai(calls, [(400, {"error": "echo test-key-not-real"})]))
    with pytest.raises(RuntimeError) as e:
        judge.judge({"repos": [], "secrets": {"total": 0}})
    assert calls[0]["json"]["model"] == "grok-4.6" and "test-key" not in str(e.value)
    monkeypatch.setattr(judge.httpx, "post", fake_xai([], [(200, responses_body({**GOOD, "score": "lots"}))]))
    with pytest.raises(Exception):  # schema violations are rejected, not guessed at
        judge.judge({"repos": [], "secrets": {"total": 0}})


def test_startup_check_names_missing_key(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "xai")
    monkeypatch.delenv("XAI_API_KEY", raising=False)
    with pytest.raises(RuntimeError, match="needs XAI_API_KEY"):
        judge.check_config()
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    with pytest.raises(RuntimeError, match="not one of"):
        judge.check_config()
    monkeypatch.setenv("LLM_PROVIDER", "stub")
    judge.check_config()


def test_xai_path_gets_only_redacted_payload(monkeypatch, tmp_path):
    """Full pipeline on the bundled planted repo with Grok mocked: no secret value may reach the request."""
    monkeypatch.setenv("LLM_PROVIDER", "xai")
    monkeypatch.setenv("XAI_API_KEY", "test-key-not-real")
    monkeypatch.delenv("LLM_MODEL", raising=False)
    clone = tmp_path / "pb"
    subprocess.run(["git", "clone", "-q", str(demo.BUNDLE), str(clone)], check=True)
    values = [f["Secret"] for f in scan.gitleaks_repo(clone)]
    assert len(values) == 3
    calls = []
    monkeypatch.setattr(judge.httpx, "post", fake_xai(calls, [(200, responses_body(GOOD))]))
    out = scan.scan_user(demo.DEMO_USER)
    sent = json.dumps(calls[0]["json"])
    assert not any(v in sent for v in values)
    assert "plantbuddy" in sent and out["result"]["secrets"]["total"] == 3
    assert out["result"]["judged_by"] == {"provider": "xai", "model": "grok-4.7"} and not out["model_saw_secret"]
