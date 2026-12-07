"""Criterion: Google requests prioritize Portuguese via langRestrict=pt.

Spies on the actual httpx.AsyncClient.get call made inside routers.books.google_request
to confirm the outgoing list call carries langRestrict=pt, country=BR, and key, and that
when the pt call already returns >= 3 items only ONE Google list request is made
(no unnecessary top-up call).
"""
import os

import httpx
import pytest

from routers import books as books_router


@pytest.mark.asyncio
async def test_pt_call_has_lang_and_country_and_single_request_when_enough_results(monkeypatch):
    calls = []
    real_get = httpx.AsyncClient.get

    async def spy_get(self, url, params=None, **kwargs):
        if "googleapis.com" in str(url):
            calls.append(dict(params or {}))
        return await real_get(self, url, params=params, **kwargs)

    monkeypatch.setattr(httpx.AsyncClient, "get", spy_get)

    items, total = await books_router.google_search("dom casmurro")

    assert len(calls) == 1, f"expected exactly one Google list request when pt returns enough items, got {len(calls)} calls: {calls}"
    first_call = calls[0]
    assert first_call.get("langRestrict") == "pt"
    assert first_call.get("country") == "BR"
    key_val = (os.environ.get("GOOGLE_BOOKS_API_KEY") or "").strip()
    if key_val:
        assert first_call.get("key") == key_val
    assert len(items) >= 3


@pytest.mark.asyncio
async def test_search_endpoint_returns_portuguese_titles(client, auth_headers):
    resp = client.get("/books/search", params={"q": "dom casmurro"}, headers=auth_headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["provider"] == "google"
    assert len(data["items"]) > 0
