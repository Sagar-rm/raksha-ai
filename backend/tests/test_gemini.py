import asyncio
import json

import httpx
import pytest
from services import gemini_service as service


def test_generation_requires_free_project(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "unit-test")
    monkeypatch.setenv("GEMINI_FREE_TIER_CONFIRMED", "false")
    with pytest.raises(service.AIServiceError, match="free-tier"):
        asyncio.run(service.generate("Help", "en", {}))


@pytest.mark.parametrize("status", [200, 429, 503, 504])
def test_rest_and_privacy(monkeypatch, status):
    monkeypatch.setenv("GEMINI_API_KEY", "unit-test")
    monkeypatch.setenv("GEMINI_FREE_TIER_CONFIRMED", "true")

    async def get(client, url, **kwargs):
        assert client.headers["x-goog-api-key"] == "unit-test" and "unit-test" not in url
        return httpx.Response(200, json={"name": "models/"+service.GEMINI_MODEL,
                                         "supportedGenerationMethods": ["generateContent"]})

    async def post(client, url, **kwargs):
        assert url.endswith(":generateContent")
        body = json.dumps(kwargs["json"])
        assert "private_value" not in body and "91.7424" not in body
        assert "earlier" in body and "rain" in body
        if status == 504:
            raise httpx.ReadTimeout("private_value")
        return httpx.Response(status, json={"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "test"}]}}]})

    monkeypatch.setattr(httpx.AsyncClient, "get", get)
    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    task = service.vani_respond("26.145, 91.7424", "hi", {
        "weather": {"rain": 5, "latitude": "private_value"}, "active_sos": "private_value",
        "family": "private_value", "location": "private_value", "history": [{"role": "user", "text": "earlier"}]})
    result = asyncio.run(task)
    if status == 200:
        assert result["source"] == "gemini"
        assert result["offline"] is not True
    else:
        # Non-200 statuses fall back to offline assistance instead of raising
        assert result["source"] == "offline"
        assert result["offline"] is True
        assert result["provider"] == "Local Knowledge Base"
        # Gemini error is sanitized (no PII, no API key)
        assert "private_value" not in str(result.get("gemini_error", ""))
        assert "unit-test" not in str(result.get("gemini_error", ""))
        # Response contains helpful offline guidance
        assert "112" in result["response"] or "emergency" in result["response"].lower()
