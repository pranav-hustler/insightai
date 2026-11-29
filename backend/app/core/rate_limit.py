"""Simple in-memory sliding-window rate limiter for expensive AI/upload endpoints."""

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import Depends, HTTPException, Request, status

from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """Thread-safe sliding window rate limiter keyed by client/user and route group."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded. Please wait before sending more requests.",
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def rate_limit_expensive(request: Request) -> None:
    """FastAPI dependency enforcing rate limits on expensive endpoints."""
    settings = get_settings()
    if not settings.rate_limit_enabled:
        return
    client_host = request.client.host if request.client else "unknown"
    auth_header = request.headers.get("authorization", "")[-16:]
    key = f"{client_host}:{auth_header}:{request.url.path}"
    rate_limiter.check(key, limit=settings.rate_limit_chat_per_minute, window_seconds=60)


def get_rate_limiter_dependency():
    return Depends(rate_limit_expensive)
