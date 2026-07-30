"""Adapters package — model provider abstraction layer.

Factory: get_adapter() returns the configured adapter based on settings.
Supports DeepSeek, Gemini, and Qwen (all OpenAI-compatible).
"""

from app.adapters.base import GlossaryPair, ModelAdapter, ModelResponse, StreamDelta, TranslateParams
from app.adapters.deepseek import DeepSeekAdapter
from app.adapters.gemini import GeminiAdapter
from app.adapters.openai_compatible import OpenAICompatibleAdapter
from app.adapters.qwen import QwenAdapter
from app.config import get_settings

__all__ = [
    "ModelAdapter",
    "ModelResponse",
    "OpenAICompatibleAdapter",
    "DeepSeekAdapter",
    "GeminiAdapter",
    "QwenAdapter",
    "GlossaryPair",
    "StreamDelta",
    "TranslateParams",
    "get_adapter",
]


def get_adapter() -> ModelAdapter:
    """Factory: select adapter based on MODEL_PROVIDER config.

    Priority:
      1. If MODEL_PROVIDER is explicitly set, use that.
      2. Auto-detect: Qwen > Gemini > DeepSeek (by key presence)
    """
    settings = get_settings()
    provider = settings.model_provider.lower()

    if provider == "qwen":
        return QwenAdapter()
    elif provider == "gemini":
        return GeminiAdapter()
    elif provider == "deepseek":
        return DeepSeekAdapter()

    # Auto-detect: prefer domestic (Qwen) for China users
    has_qwen = settings.qwen_api_key and not settings.qwen_api_key.startswith("sk-replace")
    has_gemini = settings.gemini_api_key and not settings.gemini_api_key.startswith("replace")
    has_deepseek = settings.deepseek_api_key and not settings.deepseek_api_key.startswith("sk-replace")

    if has_qwen:
        return QwenAdapter()
    if has_gemini:
        return GeminiAdapter()
    if has_deepseek:
        return DeepSeekAdapter()

    # Fallback — will fail clearly with a helpful error
    return DeepSeekAdapter()
