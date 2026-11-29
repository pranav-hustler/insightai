"""Health and readiness check endpoints."""

from fastapi import APIRouter

from app.core.config import get_settings
from app.core.database import check_database_health
from app.schemas.health import HealthResponse

router = APIRouter(tags=["System"])


@router.get("/health", response_model=HealthResponse, summary="Check backend and database health")
def get_health() -> HealthResponse:
    """Verify API availability, database connectivity, pgvector status, and LLM config."""
    settings = get_settings()
    db_status, db_dialect, pgvector_enabled = check_database_health()

    overall_status = "healthy" if db_status == "connected" else "degraded"
    return HealthResponse(
        status=overall_status,
        app_name=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        database_status=db_status,
        database_dialect=db_dialect,
        pgvector_enabled=pgvector_enabled,
        llm_provider=settings.llm_provider,
        llm_configured=settings.llm_configured,
    )
