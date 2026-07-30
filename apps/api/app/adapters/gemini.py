"""Gemini adapter — uses Google's OpenAI-compatible endpoint.

Gemini provides an OpenAI-compatible API at:
  - Endpoint: https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
  - Auth: Bearer token (GEMINI_API_KEY)
  - SSE streaming: same format as OpenAI
  - Models: gemini-2.0-flash, gemini-1.5-flash, gemini-1.5-pro

This means we can reuse OpenAICompatibleAdapter with different config.
The translation prompt and SSE parsing logic are identical.
"""

import logging

import httpx

from app.adapters.openai_compatible import OpenAICompatibleAdapter
from app.config import get_settings

logger = logging.getLogger(__name__)


class GeminiAdapter(OpenAICompatibleAdapter):
    """Google Gemini adapter via OpenAI-compatible endpoint."""

    provider_name = "Gemini"

    def __init__(self) -> None:
        settings = get_settings()
        super().__init__(
            base_url=settings.gemini_base_url,
            api_key=settings.gemini_api_key,
            model=settings.gemini_model,
            sse_timeout=settings.api_sse_timeout,
            # Gemini's OpenAI-compatible endpoint uses /chat/completions
            # (NOT /v1/chat/completions — the /v1beta/openai base already
            #  includes the version prefix)
            endpoint_path="/chat/completions",
            proxy=settings.proxy_url,
        )

    async def health_check(self) -> bool:
        """Gemini health check — uses the native models list endpoint.

        The OpenAI-compatible endpoint doesn't expose /v1/models,
        so we check via the native Gemini API instead.
        """
        try:
            settings = get_settings()
            # Native Gemini API endpoint (not the OpenAI-compatible one)
            native_url = "https://generativelanguage.googleapis.com/v1beta/models"
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(10.0),
                proxy=settings.proxy_url,
            ) as client:
                response = await client.get(
                    native_url,
                    headers={"x-goog-api-key": settings.gemini_api_key},
                )
                return response.status_code == 200
        except Exception:
            return False
