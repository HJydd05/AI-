"""Basic health check tests — verify the FastAPI app starts and responds."""

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client():
    """Create a test client for the FastAPI app."""
    return TestClient(app)


def test_health(client: TestClient) -> None:
    """GET /health should return 200 with status=ok."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "version" in data


def test_health_has_request_id(client: TestClient) -> None:
    """Response should include X-Request-ID header."""
    response = client.get("/health")
    assert "X-Request-ID" in response.headers


def test_translate_validation_error(client: TestClient) -> None:
    """POST /api/translate with empty text should return 422."""
    response = client.post("/api/translate", json={"text": ""})
    assert response.status_code == 422


def test_translate_too_long(client: TestClient) -> None:
    """POST /api/translate with text > 10000 chars should return 422."""
    response = client.post("/api/translate", json={"text": "x" * 10001})
    assert response.status_code == 422


def test_documents_not_implemented(client: TestClient) -> None:
    """POST /api/documents should return 501 (P0.5 scope)."""
    response = client.post(
        "/api/documents",
        files={"file": ("test.txt", b"hello", "text/plain")},
    )
    assert response.status_code == 501


def test_api_docs_available(client: TestClient) -> None:
    """Swagger docs should be available at /docs."""
    response = client.get("/docs")
    assert response.status_code == 200
