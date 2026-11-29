"""Multi-document comparison and summarization API routes."""

from dataclasses import asdict

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import rate_limit_expensive
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.chat import CitationSchema
from app.schemas.research import (
    CompareDocumentsRequest,
    CompareDocumentsResponse,
    ComparisonCellSchema,
    SummarizeDocumentsRequest,
    SummarizeDocumentsResponse,
)
from app.services.research_service import compare_documents_service, summarize_documents_service

router = APIRouter(prefix="/research", tags=["Research"])


@router.post(
    "/compare",
    response_model=CompareDocumentsResponse,
    dependencies=[Depends(rate_limit_expensive)],
    summary="Compare multiple documents across research dimensions",
)
async def compare_documents(
    payload: CompareDocumentsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CompareDocumentsResponse:
    """Compare selected processed PDFs across objectives, methods, datasets, results, and limitations."""
    result = await compare_documents_service(
        db=db,
        user_id=current_user.id,
        document_ids=payload.document_ids,
        dimensions=payload.dimensions,
        provider_override=payload.provider,
        model_override=payload.model,
    )
    return CompareDocumentsResponse(
        documents=result["documents"],
        dimensions=result["dimensions"],
        matrix=[ComparisonCellSchema(**cell) for cell in result["matrix"]],
        consolidated_analysis=result["consolidated_analysis"],
        citations=[CitationSchema(**asdict(c)) for c in result["citations"]],
        provider=result["provider"],
        model=result["model"],
        is_demo_mode=result["is_demo_mode"],
        setup_notice=result["setup_notice"],
        latency_ms=result["latency_ms"],
    )


@router.post(
    "/summarize",
    response_model=SummarizeDocumentsResponse,
    dependencies=[Depends(rate_limit_expensive)],
    summary="Generate a consolidated research summary across selected documents",
)
async def summarize_documents(
    payload: SummarizeDocumentsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SummarizeDocumentsResponse:
    """Summarize multiple documents into a structured, citation-backed synthesis."""
    result = await summarize_documents_service(
        db=db,
        user_id=current_user.id,
        document_ids=payload.document_ids,
        focus=payload.focus,
        provider_override=payload.provider,
        model_override=payload.model,
    )
    return SummarizeDocumentsResponse(
        document_count=result["document_count"],
        summary=result["summary"],
        citations=[CitationSchema(**asdict(c)) for c in result["citations"]],
        provider=result["provider"],
        model=result["model"],
        is_demo_mode=result["is_demo_mode"],
        setup_notice=result["setup_notice"],
        latency_ms=result["latency_ms"],
    )
