"""Same-origin cover proxy for the Stories card generator.

Google Books covers send no CORS headers, so the browser can neither embed them in a
PNG capture nor read their pixels for the gradient. The frontend fetches covers here
(authenticated) instead. Hosts are allow-listed on every redirect hop to block SSRF.
"""

import logging
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Response

from clerk_auth import require_user

router = APIRouter(prefix="/covers", tags=["covers"])
logger = logging.getLogger(__name__)

ALLOWED_HOSTS = ("books.google.com", "books.googleusercontent.com", "covers.openlibrary.org", "archive.org")
ALLOWED_SUFFIXES = (".archive.org",)  # Open Library covers redirect to archive.org mirrors
MAX_BYTES = 6 * 1024 * 1024
MAX_REDIRECTS = 4


def _host_allowed(host: str | None) -> bool:
    host = (host or "").lower()
    return host in ALLOWED_HOSTS or any(host.endswith(suffix) for suffix in ALLOWED_SUFFIXES)


def _high_res(url: str) -> str:
    """Ask the provider for a larger rendition; the card is 1080px wide."""
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    if host == "covers.openlibrary.org":
        return url.replace("-S.jpg", "-L.jpg").replace("-M.jpg", "-L.jpg")
    if host.startswith("books.google"):
        query = [(k, v) for k, v in parse_qsl(parts.query) if k not in {"edge", "fife"}]
        query.append(("fife", "w800-h1200"))
        return urlunsplit(parts._replace(query=urlencode(query)))
    return url


async def _fetch_image(client: httpx.AsyncClient, url: str) -> httpx.Response | None:
    for _ in range(MAX_REDIRECTS + 1):
        parts = urlsplit(url)
        if parts.scheme != "https" or not _host_allowed(parts.hostname):
            return None
        response = await client.get(url)
        if response.is_redirect and response.headers.get("location"):
            url = str(response.url.join(response.headers["location"]))
            continue
        if response.status_code != 200 or not response.headers.get("content-type", "").startswith("image/"):
            return None
        if len(response.content) > MAX_BYTES:
            return None
        return response
    return None


@router.get("")
async def proxy_cover(url: str = Query(min_length=8, max_length=1000), user: dict = Depends(require_user)):
    source = url.replace("http://", "https://", 1)
    if not _host_allowed(urlsplit(source).hostname):
        raise HTTPException(status_code=400, detail="Origem de capa não permitida")
    async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
        try:
            response = await _fetch_image(client, _high_res(source))
            if response is None and _high_res(source) != source:
                response = await _fetch_image(client, source)
        except httpx.HTTPError as exc:
            logger.warning("cover_proxy_failed error=%s", type(exc).__name__)
            response = None
    if response is None:
        raise HTTPException(status_code=404, detail="Capa indisponível")
    return Response(
        content=response.content,
        media_type=response.headers["content-type"],
        headers={"Cache-Control": "private, max-age=86400"},
    )
