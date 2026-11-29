"""Phase 1 tests: API health endpoint, database initialization, and CORS."""

from fastapi.testclient import TestClient
from sqlalchemy import inspect
from sqlalchemy.orm import Session


def test_health_endpoint_returns_healthy_status(client: TestClient) -> None:
    """GET /api/health should return 200 and expected diagnostic fields."""
    response = client.get("/api/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "healthy"
    assert payload["app_name"] == "InsightAI"
    assert payload["database_status"] == "connected"
    assert payload["llm_provider"] == "demo"
    assert payload["llm_configured"] is False


def test_database_schema_creates_all_core_tables(db_session: Session) -> None:
    """All normalized tables from the InsightAI schema should be created."""
    inspector = inspect(db_session.bind)
    tables = set(inspector.get_table_names())
    expected = {
        "users",
        "documents",
        "document_chunks",
        "conversations",
        "messages",
        "evaluation_datasets",
        "evaluation_results",
    }
    assert expected.issubset(tables)


def test_cors_allows_frontend_dev_origin(client: TestClient) -> None:
    """Preflight OPTIONS from Vite dev server should include CORS headers."""
    response = client.options(
        "/api/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
