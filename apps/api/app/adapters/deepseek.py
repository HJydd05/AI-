"""DeepSeek adapter — thin wrapper around OpenAICompatibleAdapter.

DeepSeek API is fully OpenAI-compatible:
  - Endpoint: https://api.deepseek.com/v1/chat/completions
  - Auth: Bearer token
  - SSE streaming: same format as OpenAI
"""

from app.adapters.openai_compatible import OpenAICompatibleAdapter
from app.config import get_settings


class DeepSeekAdapter(OpenAICompatibleAdapter):
    """DeepSeek chat completions adapter."""

    provider_name = "DeepSeek"

    def __init__(self) -> None:
        settings = get_settings()
        super().__init__(
            base_url=settings.deepseek_base_url,
            api_key=settings.deepseek_api_key,
            model=settings.deepseek_model,
            sse_timeout=settings.api_sse_timeout,
            proxy=settings.proxy_url,
        )
