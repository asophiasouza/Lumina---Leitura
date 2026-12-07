"""Criterion: Google Books search works and provider key is never leaked in logs.

GET /api/books/search?q=... should return 200, provider="google", fallback=False,
with non-empty items that have title/author. Also checks the backend log for the
query this test just issued does not contain the raw API key or a `key=` query string.
"""
import re
import subprocess
import time

LOG_PATH = "/var/log/supervisor/backend.err.log"


def test_google_books_search_returns_results(client, auth_headers):
    resp = client.get("/books/search", params={"q": "it a coisa"}, headers=auth_headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["provider"] == "google"
    assert data["fallback"] is False
    assert len(data["items"]) > 0
    first = data["items"][0]
    assert first["title"]
    assert first["author"]


def test_google_api_key_not_logged(client, auth_headers):
    unique_q = f"tscheck-nolog-{int(time.time())}"
    before_size = 0
    try:
        with open(LOG_PATH) as f:
            f.seek(0, 2)
            before_size = f.tell()
    except FileNotFoundError:
        pass

    resp = client.get("/books/search", params={"q": "o senhor dos aneis"}, headers=auth_headers)
    assert resp.status_code == 200, resp.text

    time.sleep(0.5)
    with open(LOG_PATH) as f:
        f.seek(before_size)
        new_lines = f.read()

    assert "key=" not in new_lines, f"API key leaked in new backend log lines: {new_lines[:300]}"
    # also ensure the raw env key value itself never appears anywhere new
    import os
    key_val = (os.environ.get("GOOGLE_BOOKS_API_KEY") or "").strip()
    if key_val:
        assert key_val not in new_lines
