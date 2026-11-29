"""Embedding generation service using Sentence Transformers or deterministic local embeddings."""

import hashlib
import logging
import math
import re
from functools import lru_cache
from typing import Sequence

import numpy as np

from app.core.config import get_settings

logger = logging.getLogger(__name__)
TOKEN_RE = re.compile(r"[a-z0-9]+")


def _deterministic_embed_one(text: str, dim: int) -> list[float]:
    """
    Create a deterministic L2-normalized dense vector via signed feature hashing
    over unigrams and bigrams. Intended for fast offline tests without model weights.
    """
    vec = np.zeros(dim, dtype=np.float32)
    tokens = TOKEN_RE.findall(text.lower())
    if not tokens:
        return vec.tolist()

    features = list(tokens) + [f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1)]
    for feat in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        h = int.from_bytes(digest, "little")
        idx = h % dim
        sign = 1.0 if ((h >> 63) & 1) == 0 else -1.0
        vec[idx] += sign

    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec /= norm
    return vec.tolist()


@lru_cache(maxsize=2)
def _load_sentence_transformer(model_name: str):
    """Lazily load and cache SentenceTransformer model."""
    from sentence_transformers import SentenceTransformer

    logger.info("Loading SentenceTransformer model: %s", model_name)
    return SentenceTransformer(model_name)


def generate_embeddings(
    texts: Sequence[str],
    model_name: str | None = None,
    provider_override: str | None = None,
) -> list[list[float]]:
    """Generate L2-normalized embedding vectors for a sequence of texts."""
    if not texts:
        return []

    settings = get_settings()
    provider = (provider_override or settings.embedding_provider).lower()
    target_model = model_name or settings.embedding_model

    if provider == "deterministic":
        return [_deterministic_embed_one(t, settings.embedding_dimension) for t in texts]

    try:
        model = _load_sentence_transformer(target_model)
        matrix = model.encode(
            list(texts),
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        return [row.tolist() for row in np.asarray(matrix, dtype=np.float32)]
    except Exception as exc:
        logger.warning(
            "SentenceTransformer '%s' unavailable (%s); falling back to deterministic embeddings.",
            target_model,
            exc,
        )
        return [_deterministic_embed_one(t, settings.embedding_dimension) for t in texts]


def cosine_similarity(a: Sequence[float], b: Sequence[float]) -> float:
    """Compute cosine similarity between two equal-length vectors."""
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return float(max(-1.0, min(1.0, dot / (norm_a * norm_b))))
