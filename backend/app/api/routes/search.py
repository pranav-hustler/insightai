"""Semantic and hybrid document search API routes."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.search import SearchRequest, SearchResponse, SearchResultItem
from app.services.search_service import search_chunks

router = APIRouter(prefix="/search", tags=["Search"])


@router.post("", response_model=SearchResponse, summary="Semantic and hybrid search across user PDFs")
def semantic_search(
    payload: SearchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SearchResponse:
    """Retrieve Top-K relevant chunks across the user's indexed documents."""
    results, latency_ms = search_chunks(
        db=db,
        user_id=current_user.id,
        query=payload.query,
        document_ids=payload.document_ids,
        top_k=payload.top_k,
        strategy=payload.strategy,
        min_score=payload.min_score,
    )
    return SearchResponse(
        query=payload.query,
        strategy=payload.strategy,
        total_results=len(results),
        retrieval_latency_ms=latency_ms,
        results=[
            SearchResultItem(
                chunk_id=r.chunk_id,
                document_id=r.document_id,
                document_name=r.document_name,
                page_number=r.page_number,
                chunk_index=r.chunk_index,
                content=r.content,
                semantic_score=r.semantic_score,
                keyword_score=r.keyword_score,
                combined_score=r.combined_score,
            )
            for r in results
        ],
    )
