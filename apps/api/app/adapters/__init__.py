"""Adapters package — model provider abstraction layer.

Factory: get_adapter() returns the configured adapter based on settings.
Supports DeepSeek and Gemini (both OpenAI-compatible).
"""

from app.adapters.base import GlossaryPair, ModelAdapter, ModelResponse, StreamDelta, TranslateParams
from app.adapters.deepseek import DeepSeekAdapter
from app.adapters.gemini import GeminiAdapter
from app.adapters.openai_compatible import OpenAICompatibleAdapter
from app.config import get_settings

__all__ = [
    "ModelAdapter",
    "ModelResponse",
    "OpenAICompatibleAdapter",
    "DeepSeekAdapter",
    "GeminiAdapter",
    "GlossaryPair",
    "StreamDelta",
    "TranslateParams",
    "get_adapter",
]


def get_adapter() -> ModelAdapter:
    """Factory: select adapter based on MODEL_PROVIDER config.

    Priority:
      1. If MODEL_PROVIDER is explicitly set, use that.
      2. If GEMINI_API_KEY is configured and valid, use Gemini.
      3. If DEEPSEEK_API_KEY is configured and valid, use DeepSeek.
      4. Fallback to DeepSeek (will fail with placeholder key).
    """
    settings = get_settings()
    provider = settings.model_provider.lower()

    if provider == "gemini":
        return GeminiAdapter()
    elif provider == "deepseek":
        return DeepSeekAdapter()

    # Auto-detect: prefer whichever has a real API key
    has_gemini = settings.gemini_api_key and not settings.gemini_api_key.startswith("replace")
    has_deepseek = settings.deepseek_api_key and not settings.deepseek_api_key.startswith("sk-replace")

    if has_gemini:
        return GeminiAdapter()
    if has_deepseek:
        return DeepSeekAdapter()

    # Fallback — will fail clearly with a helpful error
    return DeepSeekAdapter()
