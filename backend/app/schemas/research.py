"""Pydantic schemas for multi-document comparison and summarization."""

import uuid
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.chat import CitationSchema


class CompareDocumentsRequest(BaseModel):
    """Request to compare 2 to 10 documents across structured research dimensions."""

    document_ids: list[uuid.UUID] = Field(min_length=2, max_length=10)
    dimensions: list[str] | None = None
    provider: str | None = None
    model: str | None = None


class ComparisonCellSchema(BaseModel):
    """Single cell in the document-by-dimension comparison matrix."""

    document_id: str
    document_name: str
    dimension: str
    summary: str
    page_references: list[int]
    verified_status: str


class CompareDocumentsResponse(BaseModel):
    """Structured multi-document comparison output."""

    documents: list[dict[str, Any]]
    dimensions: list[str]
    matrix: list[ComparisonCellSchema]
    consolidated_analysis: str
    citations: list[CitationSchema]
    provider: str
    model: str
    is_demo_mode: bool
    setup_notice: str | None = None
    latency_ms: int


class SummarizeDocumentsRequest(BaseModel):
    """Request to generate a consolidated research summary."""

    document_ids: list[uuid.UUID] = Field(min_length=1, max_length=15)
    focus: str | None = Field(default=None, max_length=500)
    provider: str | None = None
    model: str | None = None


class SummarizeDocumentsResponse(BaseModel):
    """Consolidated research summary with verified citations."""

    document_count: int
    summary: str
    citations: list[CitationSchema]
    provider: str
    model: str
    is_demo_mode: bool
    setup_notice: str | None = None
    latency_ms: int
