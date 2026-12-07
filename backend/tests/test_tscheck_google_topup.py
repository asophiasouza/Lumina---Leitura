"""Criterion: automatic top-up search without language filter when pt returns < 3 items.

Monkeypatches routers.books.google_request so the pt call returns 1 item and the
unfiltered (no langRestrict) call returns several distinct items. Asserts a second
request without langRestrict is made, pt items come first, no duplicate volume_id,
max 8 items, provider stays 'google'.
"""
import pytest

from routers import books as books_router


def _volume(vid: str, title: str) -> dict:
    return {"id": vid, "volumeInfo": {"title": title, "authors": ["Autor Teste"]}}


@pytest.mark.asyncio
async def test_topup_search_runs_when_pt_returns_few_results(monkeypatch):
    calls = []

    async def fake_request(path: str = "", params=None):
        params = params or {}
        calls.append(dict(params))
        if params.get("langRestrict") == "pt":
            return {"items": [_volume("pt-1", "Livro PT Um")], "totalItems": 1}
        # unfiltered top-up call
        return {
            "items": [
                _volume("pt-1", "Livro PT Um"),  # duplicate, should be deduped
                _volume("en-1", "English Book One"),
                _volume("en-2", "English Book Two"),
                _volume("en-3", "English Book Three"),
                _volume("en-4", "English Book Four"),
                _volume("en-5", "English Book Five"),
                _volume("en-6", "English Book Six"),
                _volume("en-7", "English Book Seven"),
            ],
            "totalItems": 8,
        }

    monkeypatch.setattr(books_router, "google_request", fake_request)

    items, total = await books_router.google_search("some rare query")

    assert len(calls) == 2, f"expected a pt call and a top-up call, got {calls}"
    assert calls[0].get("langRestrict") == "pt"
    assert "langRestrict" not in calls[1]

    assert items[0].volume_id == "pt-1"
    ids = [item.volume_id for item in items]
    assert len(ids) == len(set(ids)), f"duplicate volume_id found: {ids}"
    assert len(items) <= 8


@pytest.mark.asyncio
async def test_topup_failure_keeps_pt_results(monkeypatch):
    """Criterion: top-up failure keeps pt results (no Open Library fallback)."""
    import httpx

    calls = []

    async def fake_request(path: str = "", params=None):
        params = params or {}
        calls.append(dict(params))
        if params.get("langRestrict") == "pt":
            return {"items": [_volume("pt-1", "Livro PT Um"), _volume("pt-2", "Livro PT Dois")], "totalItems": 2}
        request = __import__("httpx").Request("GET", "https://www.googleapis.com/books/v1/volumes")
        response = __import__("httpx").Response(500, request=request)
        raise httpx.HTTPStatusError("forced top-up outage", request=request, response=response)

    monkeypatch.setattr(books_router, "google_request", fake_request)

    result = await books_router.search_google_books(q="rare query with failing topup", user={"user_id": "tscheck-topup-fail-user"})

    assert result.provider == "google"
    assert result.fallback is False
    assert len(result.items) == 2
    assert {item.volume_id for item in result.items} == {"pt-1", "pt-2"}
