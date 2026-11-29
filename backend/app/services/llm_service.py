"""Configurable multi-provider LLM client with honest demo fallback."""

import logging
from dataclasses import dataclass
from typing import Sequence

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ChatMessageInput:
    """Normalized chat message passed to an LLM provider."""

    role: str  # "system" | "user" | "assistant"
    content: str


@dataclass(frozen=True)
class LLMResponse:
    """Result from LLM generation or honest demo mode."""

    content: str
    provider: str
    model: str
    is_demo_mode: bool
    setup_notice: str | None = None


def resolve_provider_config(
    provider_override: str | None = None,
    model_override: str | None = None,
) -> tuple[str, str, bool]:
    """Return (provider, model, is_configured) from settings and optional overrides."""
    settings = get_settings()
    provider = (provider_override or settings.llm_provider).strip().lower()
    model = (model_override or settings.llm_model).strip()

    if provider == "openai":
        return provider, model, bool(settings.openai_api_key)
    if provider == "gemini":
        return provider, model, bool(settings.gemini_api_key)
    if provider == "anthropic":
        return provider, model, bool(settings.anthropic_api_key)
    if provider == "ollama":
        return provider, model, bool(settings.ollama_base_url)
    return "demo", "extractive-retrieval-demo", False


async def generate_llm_response(
    messages: Sequence[ChatMessageInput],
    demo_fallback_text: str,
    provider_override: str | None = None,
    model_override: str | None = None,
    temperature: float = 0.1,
) -> LLMResponse:
    """
    Generate an answer via the configured LLM provider, or fall back honestly to
    retrieval-backed extractive synthesis when no external API key is configured.
    """
    settings = get_settings()
    provider, model, configured = resolve_provider_config(provider_override, model_override)

    if not configured or provider == "demo":
        notice = (
            "External LLM API key is not configured (running in Demo Mode with local "
            "retrieval-backed synthesis). Set LLM_PROVIDER and your API key in .env for "
            "full generative synthesis."
        )
        return LLMResponse(
            content=demo_fallback_text,
            provider="demo",
            model="extractive-retrieval-demo",
            is_demo_mode=True,
            setup_notice=notice,
        )

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            if provider == "openai":
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {settings.openai_api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": model,
                        "temperature": temperature,
                        "messages": [{"role": m.role, "content": m.content} for m in messages],
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                text = data["choices"][0]["message"]["content"]
                return LLMResponse(content=text, provider=provider, model=model, is_demo_mode=False)

            if provider == "gemini":
                system_parts = [m.content for m in messages if m.role == "system"]
                contents = [
                    {
                        "role": "model" if m.role == "assistant" else "user",
                        "parts": [{"text": m.content}],
                    }
                    for m in messages
                    if m.role != "system"
                ]
                payload: dict[str, object] = {
                    "contents": contents,
                    "generationConfig": {"temperature": temperature},
                }
                if system_parts:
                    payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(system_parts)}]}
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model}:generateContent?key={settings.gemini_api_key}"
                )
                resp = await client.post(url, json=payload)
                resp.raise_for_status()
                data = resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                return LLMResponse(content=text, provider=provider, model=model, is_demo_mode=False)

            if provider == "anthropic":
                system_prompt = "\n\n".join(m.content for m in messages if m.role == "system")
                chat_msgs = [
                    {"role": m.role, "content": m.content} for m in messages if m.role != "system"
                ]
                resp = await client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": settings.anthropic_api_key,
                        "anthropic-version": "2023-06-01",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": model,
                        "max_tokens": 1500,
                        "temperature": temperature,
                        "system": system_prompt,
                        "messages": chat_msgs,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                text = data["content"][0]["text"]
                return LLMResponse(content=text, provider=provider, model=model, is_demo_mode=False)

            if provider == "ollama":
                resp = await client.post(
                    f"{settings.ollama_base_url.rstrip('/')}/api/chat",
                    json={
                        "model": model,
                        "stream": False,
                        "options": {"temperature": temperature},
                        "messages": [{"role": m.role, "content": m.content} for m in messages],
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                text = data["message"]["content"]
                return LLMResponse(content=text, provider=provider, model=model, is_demo_mode=False)

    except Exception as exc:
        logger.warning("LLM provider '%s' call failed (%s); using honest demo fallback.", provider, exc)
        return LLMResponse(
            content=demo_fallback_text,
            provider="demo",
            model=f"{provider}-fallback-demo",
            is_demo_mode=True,
            setup_notice=(
                f"Configured provider '{provider}' could not be reached ({exc}). "
                "Returned local retrieval-backed synthesis instead."
            ),
        )

    return LLMResponse(
        content=demo_fallback_text,
        provider="demo",
        model="extractive-retrieval-demo",
        is_demo_mode=True,
        setup_notice="Unsupported LLM_PROVIDER value; using retrieval-backed Demo Mode.",
    )
