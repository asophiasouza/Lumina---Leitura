"""Criterion: GET /api/books/search without a bearer token is rejected (auth enforced)."""


def test_search_requires_auth(client):
    resp = client.get("/books/search", params={"q": "it a coisa"})
    assert resp.status_code == 401, resp.text
