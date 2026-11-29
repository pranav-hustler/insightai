"""Central API router combining all feature routers."""

from fastapi import APIRouter

from app.api.routes import (
    auth,
    chat,
    conversations,
    documents,
    evaluation,
    health,
    research,
    search,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(documents.router)
api_router.include_router(search.router)
api_router.include_router(chat.router)
api_router.include_router(conversations.router)
api_router.include_router(research.router)
api_router.include_router(evaluation.router)
