"""RAG question-answering and LangGraph agent chat API routes."""

from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.agents.research_graph import run_research_agent
from app.core.database import get_db
from app.core.rate_limit import rate_limit_expensive
from app.core.security import get_current_user
from app.models.conversation import Conversation, Message
from app.models.user import User
from app.schemas.chat import ChatRequest, ChatResponse, CitationSchema
from app.services.rag_service import run_rag_pipeline

router = APIRouter(prefix="/chat", tags=["RAG Chat"])


@router.post(
    "",
    response_model=ChatResponse,
    dependencies=[Depends(rate_limit_expensive)],
    summary="Ask a grounded question across uploaded documents",
)
async def chat_with_documents(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatResponse:
    """
    Answer user questions using grounded RAG or the 5-node LangGraph research workflow,
    persisting conversation turns in PostgreSQL/SQLite.
    """
    if payload.conversation_id is not None:
        conversation = (
            db.query(Conversation)
            .filter(
                Conversation.id == payload.conversation_id,
                Conversation.user_id == current_user.id,
            )
            .first()
        )
        if conversation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found.",
            )
    else:
        auto_title = payload.question.strip()[:60] + ("..." if len(payload.question.strip()) > 60 else "")
        conversation = Conversation(user_id=current_user.id, title=auto_title)
        db.add(conversation)
        db.flush()

    prior_rows = (
        db.query(Message)
        .filter(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    recent_history = [(m.role, m.content) for m in prior_rows[-6:]]

    # Auto-rename default title on first user question
    if len(prior_rows) == 0 and conversation.title == "New Research Session":
        conversation.title = payload.question.strip()[:60] + (
            "..." if len(payload.question.strip()) > 60 else ""
        )

    user_msg = Message(
        conversation_id=conversation.id,
        role="user",
        content=payload.question.strip(),
    )
    db.add(user_msg)
    db.flush()

    agent_trace = None
    if payload.use_agent:
        agent_out = await run_research_agent(
            db=db,
            user_id=current_user.id,
            question=payload.question,
            document_ids=payload.document_ids,
            top_k=payload.top_k,
            strategy=payload.strategy,
            provider_override=payload.provider,
            model_override=payload.model,
        )
        citations_dicts = [asdict(c) for c in agent_out["citations"]]
        assistant_msg = Message(
            conversation_id=conversation.id,
            role="assistant",
            content=agent_out["answer"],
            citations_json=citations_dicts,
            retrieved_chunk_ids=agent_out["retrieved_chunk_ids"],
            latency_ms=agent_out["latency_ms"],
        )
        db.add(assistant_msg)
        db.commit()
        db.refresh(assistant_msg)
        return ChatResponse(
            conversation_id=conversation.id,
            message_id=assistant_msg.id,
            answer=agent_out["answer"],
            citations=[CitationSchema(**c) for c in citations_dicts],
            insufficient_evidence=agent_out["insufficient_evidence"],
            citation_accuracy=agent_out["citation_accuracy"],
            unverified_citations_removed=agent_out["unverified_citations_removed"],
            injection_attempts_flagged=agent_out["injection_attempts_flagged"],
            provider=agent_out["provider"],
            model=agent_out["model"],
            is_demo_mode=agent_out["is_demo_mode"],
            setup_notice=agent_out["setup_notice"],
            latency_ms=agent_out["latency_ms"],
            agent_trace=agent_out["trace"],
        )

    rag_out = await run_rag_pipeline(
        db=db,
        user_id=current_user.id,
        question=payload.question,
        document_ids=payload.document_ids,
        recent_messages=recent_history,
        top_k=payload.top_k,
        strategy=payload.strategy,
        provider_override=payload.provider,
        model_override=payload.model,
    )
    citations_dicts = [asdict(c) for c in rag_out.citations]
    assistant_msg = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=rag_out.answer,
        citations_json=citations_dicts,
        retrieved_chunk_ids=rag_out.retrieved_chunk_ids,
        latency_ms=rag_out.latency_ms,
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return ChatResponse(
        conversation_id=conversation.id,
        message_id=assistant_msg.id,
        answer=rag_out.answer,
        citations=[CitationSchema(**c) for c in citations_dicts],
        insufficient_evidence=rag_out.insufficient_evidence,
        citation_accuracy=rag_out.citation_accuracy,
        unverified_citations_removed=rag_out.unverified_citations_removed,
        injection_attempts_flagged=rag_out.injection_attempts_flagged,
        provider=rag_out.provider,
        model=rag_out.model,
        is_demo_mode=rag_out.is_demo_mode,
        setup_notice=rag_out.setup_notice,
        latency_ms=rag_out.latency_ms,
        agent_trace=agent_trace,
    )
