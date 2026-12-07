"""Criterion: importing an Open Library search result saves the book for the user."""
import time


def test_import_openlibrary_book_appears_in_library(auth_client):
    unique_title = f"tscheck-ol-import-{int(time.time())}"
    payload = {
        "provider": "openlibrary",
        "volume_id": f"/works/OL{int(time.time())}W",
        "title": unique_title,
        "author": "tscheck Author",
        "pages": 210,
        "status": "unread",
    }
    resp = auth_client.post("/books/import", json=payload)
    assert resp.status_code == 200, resp.text
    book = resp.json()
    assert book["title"] == unique_title
    assert book["author"] == "tscheck Author"
    assert book["status"] == "unread"
    book_id = book["id"]

    listing = auth_client.get("/books")
    assert listing.status_code == 200, listing.text
    ids = [b["id"] for b in listing.json()]
    assert book_id in ids

    # cleanup: delete only the row this test created
    del_resp = auth_client.delete(f"/books/{book_id}")
    assert del_resp.status_code == 204
