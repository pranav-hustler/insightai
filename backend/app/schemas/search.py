"""Pydantic schemas for semantic and hybrid search."""

import uuid
from typing import Literal

from pydantic import BaseModel, Field


class SearchRequest(BaseModel):
    """Search query payload."""

    query: str = Field(min_length=1, max_length=2000)
    document_ids: list[uuid.UUID] | None = None
    top_k: int = Field(default=5, ge=1, le=25)
    strategy: Literal["semantic", "hybrid", "keyword"] = "hybrid"
    min_score: float = Field(default=0.15, ge=0.0, le=1.0)


class SearchResultItem(BaseModel):
    """Individual retrieved passage with provenance and similarity scores."""

    chunk_id: uuid.UUID
    document_id: uuid.UUID
    document_name: str
    page_number: int
    chunk_index: int
    content: str
    semantic_score: float
    keyword_score: float
    combined_score: float


class SearchResponse(BaseModel):
    """Search endpoint response."""

    query: str
    strategy: str
    total_results: int
    retrieval_latency_ms: float
    results: list[SearchResultItem]
