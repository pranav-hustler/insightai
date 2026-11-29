"""Semantic, keyword, and hybrid vector retrieval engine over pgvector/SQLAlchemy."""

import re
import time
import uuid
from dataclasses import dataclass
from typing import Literal

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.document import Document, DocumentChunk
from app.services.embedding_service import cosine_similarity, generate_embeddings

SearchStrategy = Literal["semantic", "hybrid", "keyword"]
WORD_RE = re.compile(r"[a-z0-9]+")
STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "he",
    "in", "is", "it", "its", "of", "on", "that", "the", "to", "was", "were", "will",
    "with", "what", "which", "who", "how", "when", "where", "why", "do", "does",
}


@dataclass(frozen=True)
class RetrievedChunk:
    """Ranked chunk returned from semantic or hybrid retrieval."""

    chunk_id: uuid.UUID
    document_id: uuid.UUID
    document_name: str
    page_number: int
    chunk_index: int
    content: str
    semantic_score: float
    keyword_score: float
    combined_score: float


def _tokenize_keywords(text: str) -> list[str]:
    return [w for w in WORD_RE.findall(text.lower()) if w not in STOPWORDS and len(w) > 1]


def compute_keyword_score(query: str, content: str) -> float:
    """Compute normalized keyword overlap + phrase match score in [0.0, 1.0]."""
    q_tokens = _tokenize_keywords(query)
    if not q_tokens:
        q_tokens = WORD_RE.findall(query.lower())
    if not q_tokens:
        return 0.0

    c_lower = content.lower()
    c_tokens = set(WORD_RE.findall(c_lower))
    matched = sum(1 for tok in set(q_tokens) if tok in c_tokens)
    coverage = matched / len(set(q_tokens))

    # Boost for multi-word exact phrase containment
    clean_q = " ".join(WORD_RE.findall(query.lower()))
    phrase_boost = 0.15 if len(clean_q) >= 6 and clean_q in c_lower else 0.0
    return float(min(1.0, coverage * 0.85 + phrase_boost if coverage > 0 else 0.0))


def search_chunks(
    db: Session,
    user_id: uuid.UUID,
    query: str,
    document_ids: list[uuid.UUID] | None = None,
    top_k: int | None = None,
    strategy: SearchStrategy = "hybrid",
    min_score: float | None = None,
    embedding_model: str | None = None,
) -> tuple[list[RetrievedChunk], float]:
    """
    Search indexed chunks belonging strictly to `user_id`.

    Returns:
        (ranked_chunks, retrieval_latency_ms)
    """
    start = time.perf_counter()
    settings = get_settings()
    k = top_k or settings.top_k_default
    threshold = min_score if min_score is not None else settings.min_similarity_score

    cleaned_query = query.strip()
    if not cleaned_query:
        return [], 0.0

    base_q = (
        db.query(DocumentChunk, Document.filename)
        .join(Document, DocumentChunk.document_id == Document.id)
        .filter(
            DocumentChunk.user_id == user_id,
            Document.user_id == user_id,
            Document.status == "processed",
        )
    )
    if document_ids:
        base_q = base_q.filter(DocumentChunk.document_id.in_(document_ids))

    query_vec: list[float] | None = None
    if strategy in ("semantic", "hybrid"):
        query_vec = generate_embeddings([cleaned_query], model_name=embedding_model)[0]

    dialect_name = db.bind.dialect.name if db.bind is not None else "sqlite"

    candidates: list[tuple[DocumentChunk, str, float]] = []
    if dialect_name == "postgresql" and query_vec is not None:
        # Native pgvector cosine distance search
        distance_expr = DocumentChunk.embedding.cosine_distance(query_vec)
        rows = (
            base_q.add_columns(distance_expr.label("distance"))
            .filter(DocumentChunk.embedding.isnot(None))
            .order_by(distance_expr.asc())
            .limit(max(k * 4, 30))
            .all()
        )
        for chunk, filename, dist in rows:
            sim = max(0.0, 1.0 - float(dist)) if dist is not None else 0.0
            candidates.append((chunk, filename, sim))
    else:
        rows = base_q.all()
        for chunk, filename in rows:
            sim = 0.0
            if query_vec is not None and chunk.embedding:
                sim = max(0.0, cosine_similarity(query_vec, chunk.embedding))
            candidates.append((chunk, filename, sim))

    scored: list[RetrievedChunk] = []
    for chunk, filename, sim_score in candidates:
        kw_score = compute_keyword_score(cleaned_query, chunk.content)
        if strategy == "semantic":
            combined = sim_score
        elif strategy == "keyword":
            combined = kw_score
        else:
            combined = 0.72 * sim_score + 0.28 * kw_score

        if combined < threshold:
            continue

        scored.append(
            RetrievedChunk(
                chunk_id=chunk.id,
                document_id=chunk.document_id,
                document_name=filename,
                page_number=chunk.page_number,
                chunk_index=chunk.chunk_index,
                content=chunk.content,
                semantic_score=round(sim_score, 4),
                keyword_score=round(kw_score, 4),
                combined_score=round(combined, 4),
            )
        )

    scored.sort(key=lambda item: item.combined_score, reverse=True)
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    return scored[:k], round(elapsed_ms, 2)
