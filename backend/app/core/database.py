"""SQLAlchemy database engine, session management, and PostgreSQL/pgvector helpers."""

import logging
from collections.abc import Generator
from typing import Tuple

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    """Base declarative class for all ORM models."""


def create_db_engine(database_url: str) -> Engine:
    """Create a SQLAlchemy engine configured for PostgreSQL or SQLite."""
    connect_args = {}
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False

    return create_engine(
        database_url,
        pool_pre_ping=True,
        connect_args=connect_args,
    )


settings = get_settings()
engine = create_db_engine(settings.database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Initialize database extensions (pgvector on PostgreSQL) and tables."""
    if settings.is_postgres:
        try:
            with engine.begin() as conn:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        except SQLAlchemyError as exc:
            logger.warning("Could not initialize pgvector extension: %s", exc)
    Base.metadata.create_all(bind=engine)


def check_database_health(db_engine: Engine | None = None) -> Tuple[str, str, bool]:
    """
    Verify database connectivity and pgvector availability.

    Returns:
        (status, dialect_name, pgvector_enabled)
    """
    target_engine = db_engine or engine
    dialect = target_engine.dialect.name
    pgvector_enabled = False

    try:
        with target_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            if dialect == "postgresql":
                row = conn.execute(
                    text("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
                ).first()
                pgvector_enabled = row is not None
        return ("connected", dialect, pgvector_enabled)
    except SQLAlchemyError as exc:
        logger.error("Database health check failed: %s", exc)
        return ("disconnected", dialect, False)
