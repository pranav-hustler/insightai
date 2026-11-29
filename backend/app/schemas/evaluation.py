"""Pydantic schemas for RAG evaluation datasets, runs, and metrics."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class EvaluationItemSchema(BaseModel):
    """Single ground-truth evaluation test case."""

    query: str = Field(min_length=3, max_length=1000)
    expected_document: str = ""
    expected_page: int | None = None
    expected_terms: list[str] = []


class EvaluationDatasetCreateRequest(BaseModel):
    """Create a custom evaluation dataset."""

    name: str = Field(min_length=2, max_length=200)
    description: str = ""
    items: list[EvaluationItemSchema] = Field(min_length=1, max_length=50)


class EvaluationDatasetResponse(BaseModel):
    """Evaluation dataset metadata and items."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: str
    items_json: list[dict[str, Any]]
    created_at: datetime


class EvaluationRunRequest(BaseModel):
    """Parameters for running an evaluation experiment."""

    dataset_id: uuid.UUID | None = None
    chunk_size: int = Field(default=800, ge=150, le=3000)
    chunk_overlap: int = Field(default=120, ge=0, le=600)
    top_k: int = Field(default=3, ge=1, le=15)
    strategy: Literal["semantic", "hybrid", "keyword"] = "hybrid"
    embedding_provider: Literal["deterministic", "sentence_transformers"] = "deterministic"
    use_user_documents: bool = False


class HumanReviewUpdateRequest(BaseModel):
    """Record human evaluation faithfulness score and reviewer notes."""

    human_faithfulness_score: float = Field(ge=0.0, le=1.0)
    reviewer_notes: str = Field(default="", max_length=1000)


class EvaluationResultResponse(BaseModel):
    """Measured metrics and provenance from an evaluation experiment."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    dataset_id: uuid.UUID
    config_json: dict[str, Any]
    precision_at_k: float
    recall_at_k: float
    mrr: float
    faithfulness_score: float | None
    citation_accuracy: float
    avg_latency_ms: float
    details_json: dict[str, Any]
    created_at: datetime
