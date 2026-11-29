"""Health check response schemas."""

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """System health status returned by GET /api/health."""

    status: str
    app_name: str
    version: str
    environment: str
    database_status: str
    database_dialect: str
    pgvector_enabled: bool
    llm_provider: str
    llm_configured: bool
