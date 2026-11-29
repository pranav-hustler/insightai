"""Evaluation dataset, experiment execution, and metrics API routes."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import rate_limit_expensive
from app.core.security import get_current_user
from app.models.evaluation import EvaluationDataset, EvaluationResult
from app.models.user import User
from app.schemas.evaluation import (
    EvaluationDatasetCreateRequest,
    EvaluationDatasetResponse,
    EvaluationResultResponse,
    EvaluationRunRequest,
    HumanReviewUpdateRequest,
)
from app.services.evaluation_service import (
    ensure_default_evaluation_dataset,
    run_evaluation_experiment,
)

router = APIRouter(prefix="/evaluation", tags=["Evaluation"])


@router.get(
    "/datasets",
    response_model=list[EvaluationDatasetResponse],
    summary="List evaluation datasets",
)
def list_datasets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[EvaluationDatasetResponse]:
    """List user-owned and curated evaluation datasets (creating default if absent)."""
    ensure_default_evaluation_dataset(db, current_user.id)
    datasets = (
        db.query(EvaluationDataset)
        .filter((EvaluationDataset.user_id == current_user.id) | (EvaluationDataset.user_id.is_(None)))
        .order_by(EvaluationDataset.created_at.desc())
        .all()
    )
    return [EvaluationDatasetResponse.model_validate(d) for d in datasets]


@router.post(
    "/datasets",
    response_model=EvaluationDatasetResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a custom evaluation dataset",
)
def create_dataset(
    payload: EvaluationDatasetCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvaluationDatasetResponse:
    """Create a custom curated test dataset for RAG evaluation."""
    dataset = EvaluationDataset(
        user_id=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        items_json=[item.model_dump() for item in payload.items],
    )
    db.add(dataset)
    db.commit()
    db.refresh(dataset)
    return EvaluationDatasetResponse.model_validate(dataset)


@router.get(
    "/metrics",
    response_model=list[EvaluationResultResponse],
    summary="List recorded evaluation experiment metrics",
)
def get_evaluation_metrics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[EvaluationResultResponse]:
    """Return past evaluation runs ordered newest first."""
    results = (
        db.query(EvaluationResult)
        .filter(EvaluationResult.user_id == current_user.id)
        .order_by(EvaluationResult.created_at.desc())
        .all()
    )
    return [EvaluationResultResponse.model_validate(r) for r in results]


@router.post(
    "/run",
    response_model=EvaluationResultResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_expensive)],
    summary="Run an evaluation experiment and record measured metrics",
)
async def run_evaluation(
    payload: EvaluationRunRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvaluationResultResponse:
    """Execute a retrieval & RAG evaluation run with the specified configuration."""
    result = await run_evaluation_experiment(
        db=db,
        user_id=current_user.id,
        dataset_id=payload.dataset_id,
        chunk_size=payload.chunk_size,
        chunk_overlap=payload.chunk_overlap,
        top_k=payload.top_k,
        strategy=payload.strategy,
        embedding_provider=payload.embedding_provider,
        use_user_documents=payload.use_user_documents,
    )
    return EvaluationResultResponse.model_validate(result)


@router.patch(
    "/results/{result_id}/human-review",
    response_model=EvaluationResultResponse,
    summary="Submit human faithfulness evaluation for an experiment run",
)
def update_human_review(
    result_id: uuid.UUID,
    payload: HumanReviewUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvaluationResultResponse:
    """Record manual human evaluation faithfulness score and reviewer notes."""
    result = (
        db.query(EvaluationResult)
        .filter(EvaluationResult.id == result_id, EvaluationResult.user_id == current_user.id)
        .first()
    )
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Evaluation result not found.",
        )

    details = dict(result.details_json or {})
    details["human_evaluation"] = {
        "status": "reviewed",
        "human_faithfulness_score": payload.human_faithfulness_score,
        "reviewer_notes": payload.reviewer_notes.strip(),
    }
    result.details_json = details
    db.add(result)
    db.commit()
    db.refresh(result)
    return EvaluationResultResponse.model_validate(result)
