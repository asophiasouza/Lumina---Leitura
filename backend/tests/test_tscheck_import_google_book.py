"""Criterion: importing a Google search result saves the book with Google's title."""


def test_import_google_book_uses_google_title(auth_client):
    search = auth_client.get("/books/search", params={"q": "romeu e julieta"})
    assert search.status_code == 200, search.text
    data = search.json()
    assert data["provider"] == "google", f"Google search is not healthy, got provider={data['provider']}"
    assert len(data["items"]) > 0
    first = data["items"][0]

    resp = auth_client.post(
        "/books/import",
        json={
            "provider": "google",
            "volume_id": first["volume_id"],
            "status": "unread",
        },
    )
    assert resp.status_code == 200, resp.text
    book = resp.json()
    assert book["title"] == first["title"]
    book_id = book["id"]

    del_resp = auth_client.delete(f"/books/{book_id}")
    assert del_resp.status_code == 204
