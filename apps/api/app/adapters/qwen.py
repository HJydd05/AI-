"""Qwen adapter — Alibaba DashScope via OpenAI-compatible endpoint.

Qwen (通义千问) provides an OpenAI-compatible API:
  - Endpoint: https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions
  - Auth: Bearer token (DASHSCOPE_API_KEY)
  - SSE streaming: same format as OpenAI
  - Models: qwen-turbo (fast/cheap), qwen-plus (balanced), qwen-max (best)

This is a domestic Chinese service — no VPN/proxy needed.
"""

import httpx

from app.adapters.openai_compatible import OpenAICompatibleAdapter
from app.config import get_settings


class QwenAdapter(OpenAICompatibleAdapter):
    """Alibaba Qwen adapter via DashScope OpenAI-compatible endpoint."""

    provider_name = "Qwen"

    def __init__(self) -> None:
        settings = get_settings()
        super().__init__(
            base_url=settings.qwen_base_url,
            api_key=settings.qwen_api_key,
            model=settings.qwen_model,
            sse_timeout=settings.api_sse_timeout,
            # Base URL already includes /v1, so endpoint is /chat/completions
            endpoint_path="/chat/completions",
            proxy=settings.proxy_url,
        )

    async def health_check(self) -> bool:
        """Qwen health check — base_url already includes /v1, so models
        endpoint is {base_url}/models (not {base_url}/v1/models).
        """
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(10.0),
                proxy=self._proxy,
            ) as client:
                response = await client.get(
                    f"{self._base_url}/models",
                    headers=self._headers,
                )
                return response.status_code == 200
        except Exception:
            return False
