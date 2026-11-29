"""Pydantic schemas for RAG chat, citations, and conversation memory."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class CitationSchema(BaseModel):
    """Verified source citation attached to an assistant response."""

    source_index: int
    chunk_id: str
    document_id: str
    document_name: str
    page_number: int
    similarity_score: float
    excerpt: str
    verified: bool = True


class ChatRequest(BaseModel):
    """Payload for asking a question in RAG or LangGraph multi-agent mode."""

    question: str = Field(min_length=1, max_length=4000)
    conversation_id: uuid.UUID | None = None
    document_ids: list[uuid.UUID] | None = None
    top_k: int = Field(default=5, ge=1, le=20)
    strategy: Literal["semantic", "hybrid", "keyword"] = "hybrid"
    use_agent: bool = False
    provider: str | None = None
    model: str | None = None


class ChatResponse(BaseModel):
    """Structured answer separated from supporting source citations."""

    conversation_id: uuid.UUID
    message_id: uuid.UUID
    answer: str
    citations: list[CitationSchema]
    insufficient_evidence: bool
    citation_accuracy: float
    unverified_citations_removed: int
    injection_attempts_flagged: int
    provider: str
    model: str
    is_demo_mode: bool
    setup_notice: str | None = None
    latency_ms: int
    agent_trace: list[dict[str, Any]] | None = None


class ConversationCreateRequest(BaseModel):
    """Create a new conversation session."""

    title: str = Field(default="New Research Session", min_length=1, max_length=255)


class ConversationRenameRequest(BaseModel):
    """Rename an existing conversation."""

    title: str = Field(min_length=1, max_length=255)


class MessageResponse(BaseModel):
    """Stored message turn in a conversation."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role: str
    content: str
    citations_json: list[dict[str, Any]] | None = None
    latency_ms: int | None = None
    created_at: datetime


class ConversationSummaryResponse(BaseModel):
    """Conversation metadata for sidebar listing."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    message_count: int = 0
    created_at: datetime
    updated_at: datetime


class ConversationDetailResponse(BaseModel):
    """Full conversation with persisted message history."""

    id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime
    messages: list[MessageResponse]
