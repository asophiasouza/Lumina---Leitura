"""Pre-scaffolded pytest fixtures for the FastAPI backend.

Tests hit the live uvicorn process managed by supervisor (not an in-process ASGI app), so
the app under test is the same one the frontend and Playwright see. Do NOT re-create this
file — add app-specific fixtures below the marker at the bottom.
"""

import os

import httpx
import pytest
import pytest_asyncio
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8001")
API_URL = f"{BACKEND_URL}/api"


def api_url(path: str = "") -> str:
    """Absolute URL for an /api route: api_url("/status") -> http://localhost:8001/api/status."""
    return f"{API_URL}{path}"


@pytest.fixture(scope="session")
def backend_url() -> str:
    return BACKEND_URL


@pytest.fixture
def client():
    """Sync httpx client rooted at /api — the default for endpoint tests.

    Example:
        def test_status(client):
            assert client.get("/status").status_code == 200
    """
    with httpx.Client(base_url=API_URL, timeout=30.0) as c:
        yield c


@pytest_asyncio.fixture
async def aclient():
    """Async variant, for tests that also await motor/backend helpers directly."""
    async with httpx.AsyncClient(base_url=API_URL, timeout=30.0) as c:
        yield c


# --- app-specific fixtures below this line ---

CLERK_SECRET_KEY = os.environ.get("CLERK_SECRET_KEY", "")
CLERK_TEST_USER_ID = "user_3N9HcfBFcYRCtG5fJuQPSyZwzLD"


def _clerk_jwt() -> str:
    """Mint a fresh short-lived session JWT for the briefing's Clerk test user.

    Tokens expire ~60s after issuance, so this is called per-test (not session-scoped).
    """
    headers = {
        "Authorization": f"Bearer {CLERK_SECRET_KEY}",
        "Content-Type": "application/json",
        "User-Agent": "tscheck-backend-tests/1.0",
    }
    with httpx.Client(timeout=15.0) as c:
        sess = c.post("https://api.clerk.com/v1/sessions", headers=headers, json={"user_id": CLERK_TEST_USER_ID})
        sess.raise_for_status()
        sess_id = sess.json()["id"]
        tok = c.post(f"https://api.clerk.com/v1/sessions/{sess_id}/tokens", headers=headers, json={})
        tok.raise_for_status()
        return tok.json()["jwt"]


@pytest.fixture
def auth_headers() -> dict:
    """Authorization header for the seeded Clerk test user (fresh JWT per test)."""
    return {"Authorization": f"Bearer {_clerk_jwt()}"}


@pytest.fixture
def auth_client(auth_headers):
    """httpx client rooted at /api, pre-authenticated as the Clerk test user."""
    with httpx.Client(base_url=API_URL, timeout=30.0, headers=auth_headers) as c:
        yield c
