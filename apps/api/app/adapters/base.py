"""Abstract model adapter — defines the interface all providers must implement.

This abstraction lets us swap DeepSeek → OpenAI → other providers without
touching service-layer code. Each adapter handles:
  1. Building the system/user prompt for translation
  2. Calling the provider's API (streaming or non-streaming)
  3. Yielding text deltas for SSE streaming
  4. Returning metadata (detected language, token usage)
"""

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass, field


@dataclass
class GlossaryPair:
    """A single source→target glossary entry."""

    source: str
    target: str


@dataclass
class TranslateParams:
    """Parameters for a single translation request."""

    text: str
    source_lang: str = "auto"  # auto | en | zh
    target_lang: str = "zh"  # zh | en
    glossary: list[GlossaryPair] = field(default_factory=list)


@dataclass
class ModelResponse:
    """Non-streaming response from the model."""

    translated_text: str
    detected_lang: str = "unknown"
    finish_reason: str = "stop"


@dataclass
class StreamDelta:
    """A single delta in a streaming response."""

    text: str = ""


class ModelAdapter(ABC):
    """Abstract base — all model providers implement this interface."""

    @abstractmethod
    async def translate_stream(self, params: TranslateParams) -> AsyncIterator[StreamDelta]:
        """Stream translation deltas. The final delta has finish_reason in metadata."""
        ...
        # yield StreamDelta(text="...")  # noqa: ERA001 — placeholder for type checker
        yield StreamDelta()  # pragma: no cover

    @abstractmethod
    async def translate(self, params: TranslateParams) -> ModelResponse:
        """Non-streaming translation — returns the full result at once."""
        ...

    @abstractmethod
    async def health_check(self) -> bool:
        """Quick connectivity check — returns True if the provider is reachable."""
        ...
