"""Pydantic schemas for document upload, listing, viewing, and deletion."""

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class DocumentChunkResponse(BaseModel):
    """Chunk preview returned for document inspection and viewer."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    page_number: int
    chunk_index: int
    token_count: int
    content: str


class DocumentResponse(BaseModel):
    """Document metadata and processing status returned by API."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    filename: str
    file_hash: str
    file_size_bytes: int
    page_count: int
    status: str
    error_message: str | None
    metadata_json: dict[str, Any]
    chunk_count: int = 0
    created_at: datetime
    updated_at: datetime


class DocumentDetailResponse(DocumentResponse):
    """Detailed document view including extracted chunks."""

    chunks: list[DocumentChunkResponse] = []


class DocumentUploadItemResult(BaseModel):
    """Outcome for a single uploaded file in a batch upload request."""

    filename: str
    status: str
    duplicate: bool = False
    message: str
    document: DocumentResponse | None = None


class DocumentUploadBatchResponse(BaseModel):
    """Batch upload response summarizing all uploaded PDFs."""

    uploaded_count: int
    duplicate_count: int
    failed_count: int
    results: list[DocumentUploadItemResult]


class DocumentPageContent(BaseModel):
    """Reconstructed page text for the frontend document viewer."""

    page_number: int
    content: str
    chunk_count: int


class DocumentContentResponse(BaseModel):
    """Full page-by-page viewer payload for a processed document."""

    document_id: uuid.UUID
    filename: str
    page_count: int
    pages: list[DocumentPageContent]
