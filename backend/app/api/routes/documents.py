"""Document upload, listing, inspection, and deletion API routes."""

import uuid
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit_expensive
from app.core.security import get_current_user
from app.models.document import Document, DocumentChunk
from app.models.user import User
from app.schemas.document import (
    DocumentChunkResponse,
    DocumentContentResponse,
    DocumentDetailResponse,
    DocumentPageContent,
    DocumentResponse,
    DocumentUploadBatchResponse,
    DocumentUploadItemResult,
)
from app.services.chunking_service import chunk_pages
from app.services.embedding_service import generate_embeddings
from app.services.pdf_service import (
    compute_sha256,
    extract_pdf_pages,
    sanitize_filename,
    validate_pdf_bytes,
)

router = APIRouter(prefix="/documents", tags=["Documents"])


def _to_document_response(doc: Document, chunk_count: int) -> DocumentResponse:
    return DocumentResponse(
        id=doc.id,
        filename=doc.filename,
        file_hash=doc.file_hash,
        file_size_bytes=doc.file_size_bytes,
        page_count=doc.page_count,
        status=doc.status,
        error_message=doc.error_message,
        metadata_json=doc.metadata_json or {},
        chunk_count=chunk_count,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


def _get_owned_document(db: Session, document_id: uuid.UUID, user_id: uuid.UUID) -> Document:
    doc = (
        db.query(Document)
        .filter(Document.id == document_id, Document.user_id == user_id)
        .first()
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    return doc


@router.post(
    "/upload",
    response_model=DocumentUploadBatchResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_expensive)],
    summary="Upload and process one or more PDF documents",
)
async def upload_documents(
    files: list[UploadFile] = File(...),
    chunk_size: int | None = Query(default=None, ge=100, le=4000),
    chunk_overlap: int | None = Query(default=None, ge=0, le=1000),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentUploadBatchResponse:
    """Validate, extract, chunk, embed, and store uploaded PDF documents for the current user."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one PDF file must be provided.",
        )

    settings = get_settings()
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    eff_chunk_size = chunk_size or settings.chunk_size
    eff_chunk_overlap = chunk_overlap if chunk_overlap is not None else settings.chunk_overlap

    user_upload_dir = Path(settings.upload_dir) / str(current_user.id)
    user_upload_dir.mkdir(parents=True, exist_ok=True)

    results: list[DocumentUploadItemResult] = []
    uploaded_count = 0
    duplicate_count = 0
    failed_count = 0

    for upload in files:
        safe_name = sanitize_filename(upload.filename or "document.pdf")
        if not safe_name.lower().endswith(".pdf"):
            failed_count += 1
            results.append(
                DocumentUploadItemResult(
                    filename=safe_name,
                    status="failed",
                    message="Only PDF (.pdf) files are accepted.",
                )
            )
            continue

        raw_bytes = await upload.read()
        try:
            validate_pdf_bytes(raw_bytes, max_size_bytes=max_bytes)
        except ValueError as exc:
            failed_count += 1
            results.append(
                DocumentUploadItemResult(
                    filename=safe_name,
                    status="failed",
                    message=str(exc),
                )
            )
            continue

        file_hash = compute_sha256(raw_bytes)
        existing = (
            db.query(Document)
            .filter(Document.user_id == current_user.id, Document.file_hash == file_hash)
            .first()
        )
        if existing is not None:
            duplicate_count += 1
            existing_chunks = (
                db.query(func.count(DocumentChunk.id))
                .filter(DocumentChunk.document_id == existing.id)
                .scalar()
                or 0
            )
            results.append(
                DocumentUploadItemResult(
                    filename=safe_name,
                    status=existing.status,
                    duplicate=True,
                    message=f"Duplicate of existing document '{existing.filename}'.",
                    document=_to_document_response(existing, int(existing_chunks)),
                )
            )
            continue

        doc_id = uuid.uuid4()
        doc = Document(
            id=doc_id,
            user_id=current_user.id,
            filename=safe_name,
            file_hash=file_hash,
            file_size_bytes=len(raw_bytes),
            page_count=0,
            status="processing",
            metadata_json={},
        )
        db.add(doc)
        db.flush()

        # Persist raw PDF safely on disk under server-controlled UUID path
        stored_path = user_upload_dir / f"{doc_id}.pdf"
        stored_path.write_bytes(raw_bytes)

        try:
            extraction = extract_pdf_pages(raw_bytes)
            doc.page_count = extraction.page_count
            doc.metadata_json = extraction.metadata

            if extraction.is_ocr_required:
                doc.status = "ocr_required"
                doc.error_message = (
                    "No extractable text found. This appears to be a scanned or image-only PDF; "
                    "OCR preprocessing is required before indexing."
                )
                db.commit()
                db.refresh(doc)
                failed_count += 1
                results.append(
                    DocumentUploadItemResult(
                        filename=safe_name,
                        status="ocr_required",
                        message=doc.error_message,
                        document=_to_document_response(doc, 0),
                    )
                )
                continue

            text_chunks = chunk_pages(
                extraction.pages,
                chunk_size=eff_chunk_size,
                chunk_overlap=eff_chunk_overlap,
            )
            if not text_chunks:
                doc.status = "ocr_required"
                doc.error_message = "No indexable text chunks could be extracted from this PDF."
                db.commit()
                db.refresh(doc)
                failed_count += 1
                results.append(
                    DocumentUploadItemResult(
                        filename=safe_name,
                        status="ocr_required",
                        message=doc.error_message,
                        document=_to_document_response(doc, 0),
                    )
                )
                continue

            vectors = generate_embeddings([c.content for c in text_chunks])
            for chunk_obj, vec in zip(text_chunks, vectors):
                db.add(
                    DocumentChunk(
                        document_id=doc.id,
                        user_id=current_user.id,
                        content=chunk_obj.content,
                        page_number=chunk_obj.page_number,
                        chunk_index=chunk_obj.chunk_index,
                        token_count=chunk_obj.token_count,
                        embedding=vec,
                    )
                )

            doc.status = "processed"
            doc.error_message = None
            db.commit()
            db.refresh(doc)
            uploaded_count += 1
            results.append(
                DocumentUploadItemResult(
                    filename=safe_name,
                    status="processed",
                    message=f"Processed {extraction.page_count} pages into {len(text_chunks)} chunks.",
                    document=_to_document_response(doc, len(text_chunks)),
                )
            )
        except ValueError as exc:
            doc.status = "failed"
            doc.error_message = str(exc)
            db.commit()
            db.refresh(doc)
            failed_count += 1
            results.append(
                DocumentUploadItemResult(
                    filename=safe_name,
                    status="failed",
                    message=str(exc),
                    document=_to_document_response(doc, 0),
                )
            )
        except Exception as exc:
            db.rollback()
            if stored_path.exists():
                stored_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Unexpected error processing '{safe_name}': {exc}",
            ) from exc

    return DocumentUploadBatchResponse(
        uploaded_count=uploaded_count,
        duplicate_count=duplicate_count,
        failed_count=failed_count,
        results=results,
    )


@router.get("", response_model=list[DocumentResponse], summary="List user documents")
def list_documents(
    search: str | None = Query(default=None, max_length=200),
    doc_status: str | None = Query(default=None, alias="status"),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DocumentResponse]:
    """List documents owned by the authenticated user with optional search and filters."""
    query = db.query(Document).filter(Document.user_id == current_user.id)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(Document.filename.ilike(pattern))
    if doc_status:
        query = query.filter(Document.status == doc_status.strip().lower())
    if date_from:
        query = query.filter(Document.created_at >= date_from)
    if date_to:
        query = query.filter(Document.created_at <= date_to)

    docs = query.order_by(Document.created_at.desc()).all()
    if not docs:
        return []

    doc_ids = [d.id for d in docs]
    counts = dict(
        db.query(DocumentChunk.document_id, func.count(DocumentChunk.id))
        .filter(DocumentChunk.document_id.in_(doc_ids))
        .group_by(DocumentChunk.document_id)
        .all()
    )
    return [_to_document_response(d, int(counts.get(d.id, 0))) for d in docs]


@router.get(
    "/{document_id}",
    response_model=DocumentDetailResponse,
    summary="Get document details and chunks",
)
def get_document(
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetailResponse:
    """Return metadata and indexed chunks for a user-owned document."""
    doc = _get_owned_document(db, document_id, current_user.id)
    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == doc.id, DocumentChunk.user_id == current_user.id)
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )
    return DocumentDetailResponse(
        id=doc.id,
        filename=doc.filename,
        file_hash=doc.file_hash,
        file_size_bytes=doc.file_size_bytes,
        page_count=doc.page_count,
        status=doc.status,
        error_message=doc.error_message,
        metadata_json=doc.metadata_json or {},
        chunk_count=len(chunks),
        created_at=doc.created_at,
        updated_at=doc.updated_at,
        chunks=[DocumentChunkResponse.model_validate(c) for c in chunks],
    )


@router.get(
    "/{document_id}/content",
    response_model=DocumentContentResponse,
    summary="Get reconstructed page-by-page document viewer content",
)
def get_document_content(
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentContentResponse:
    """Return extracted text grouped by page for the Document Viewer."""
    doc = _get_owned_document(db, document_id, current_user.id)
    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == doc.id, DocumentChunk.user_id == current_user.id)
        .order_by(DocumentChunk.page_number.asc(), DocumentChunk.chunk_index.asc())
        .all()
    )
    pages_map: dict[int, list[str]] = {}
    for ch in chunks:
        pages_map.setdefault(ch.page_number, []).append(ch.content)

    pages = [
        DocumentPageContent(
            page_number=page_num,
            content="\n\n".join(parts),
            chunk_count=len(parts),
        )
        for page_num, parts in sorted(pages_map.items())
    ]
    return DocumentContentResponse(
        document_id=doc.id,
        filename=doc.filename,
        page_count=doc.page_count,
        pages=pages,
    )


@router.delete(
    "/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a document and its indexed chunks",
)
def delete_document(
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete a user-owned document, its chunks, and its stored PDF file."""
    doc = _get_owned_document(db, document_id, current_user.id)
    settings = get_settings()
    stored_path = Path(settings.upload_dir) / str(current_user.id) / f"{doc.id}.pdf"
    if stored_path.exists():
        stored_path.unlink(missing_ok=True)
    db.delete(doc)
    db.commit()
