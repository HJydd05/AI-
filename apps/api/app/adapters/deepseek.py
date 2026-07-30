"""DeepSeek adapter — implements ModelAdapter for the DeepSeek chat API.

DeepSeek uses an OpenAI-compatible /v1/chat/completions endpoint with
streaming support via SSE. This adapter:
  1. Builds a translation-focused system prompt
  2. Injects glossary terms as instructions
  3. Calls the API with stream=True
  4. Yields text deltas as they arrive
"""

import logging
from collections.abc import AsyncIterator

import httpx

from app.adapters.base import (
    GlossaryPair,
    ModelAdapter,
    ModelResponse,
    StreamDelta,
    TranslateParams,
)
from app.config import get_settings
from app.errors import ModelUnavailableError, UpstreamTimeoutError

logger = logging.getLogger(__name__)

# ── Prompt templates ────────────────────────────────────────────

_SYSTEM_PROMPT_ZH = """\
You are a professional English-to-Chinese translator specialized in \
technical and business documents. Follow these rules strictly:

1. Translate naturally and idiomatically — not word-by-word.
2. Preserve formatting: paragraphs, bullet points, code blocks, URLs.
3. If a glossary is provided, ALWAYS use the specified translations.
4. Do not add explanations, notes, or commentary — output ONLY the translation.
5. For technical terms not in the glossary, use the most common industry translation.
6. If the source text contains code or code snippets, keep them unchanged.
"""

_SYSTEM_PROMPT_EN = """\
You are a professional Chinese-to-English translator specialized in \
technical and business documents. Follow these rules strictly:

1. Translate naturally and idiomatically — not word-by-word.
2. Preserve formatting: paragraphs, bullet points, code blocks, URLs.
3. If a glossary is provided, ALWAYS use the specified translations.
4. Do not add explanations, notes, or commentary — output ONLY the translation.
5. For technical terms not in the glossary, use the most common industry translation.
6. If the source text contains code or code snippets, keep them unchanged.
"""

_SYSTEM_PROMPT_AUTO = """\
You are a professional translator specialized in technical and business documents.
Detect the source language automatically and translate to the target language.
Follow these rules strictly:

1. Translate naturally and idiomatically — not word-by-word.
2. Preserve formatting: paragraphs, bullet points, code blocks, URLs.
3. If a glossary is provided, ALWAYS use the specified translations.
4. Do not add explanations, notes, or commentary — output ONLY the translation.
5. For technical terms not in the glossary, use the most common industry translation.
6. If the source text contains code or code snippets, keep them unchanged.
"""


def _build_system_prompt(source_lang: str, target_lang: str) -> str:
    """Select the appropriate system prompt based on direction."""
    if source_lang == "en" and target_lang == "zh":
        return _SYSTEM_PROMPT_ZH
    if source_lang == "zh" and target_lang == "en":
        return _SYSTEM_PROMPT_EN
    return _SYSTEM_PROMPT_AUTO


def _build_glossary_instruction(glossary: list[GlossaryPair]) -> str:
    """Build glossary instructions appended to the user message."""
    if not glossary:
        return ""
    entries = "\n".join(f"  - \"{g.source}\" → \"{g.target}\"" for g in glossary)
    return f"\n\n--- Glossary (use these exact translations) ---\n{entries}\n--- End Glossary ---"


class DeepSeekAdapter(ModelAdapter):
    """DeepSeek chat completions adapter with streaming support."""

    def __init__(self) -> None:
        self._settings = get_settings()
        self._endpoint = f"{self._settings.deepseek_base_url.rstrip('/')}/v1/chat/completions"
        self._headers = {
            "Authorization": f"Bearer {self._settings.deepseek_api_key}",
            "Content-Type": "application/json",
        }
        self._timeout = httpx.Timeout(
            connect=10.0,
            read=float(self._settings.api_sse_timeout),
            write=10.0,
            pool=10.0,
        )

    def _build_payload(self, params: TranslateParams, *, stream: bool) -> dict:
        """Build the request payload for DeepSeek API."""
        system_prompt = _build_system_prompt(params.source_lang, params.target_lang)
        user_content = params.text + _build_glossary_instruction(params.glossary)

        return {
            "model": self._settings.deepseek_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
            "stream": stream,
            "temperature": 0.3,  # Low temperature for consistent translations
            "max_tokens": 4096,
        }

    async def translate_stream(self, params: TranslateParams) -> AsyncIterator[StreamDelta]:
        """Stream translation deltas from DeepSeek."""
        payload = self._build_payload(params, stream=True)

        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                async with client.stream(
                    "POST", self._endpoint, headers=self._headers, json=payload
                ) as response:
                    if response.status_code != 200:
                        body = await response.aread()
                        logger.error(
                            "DeepSeek API error: status=%d body=%s",
                            response.status_code,
                            body[:500],
                        )
                        raise ModelUnavailableError(
                            "Translation model returned an error",
                            details={"upstream_status": response.status_code},
                        )

                    # Parse SSE stream from DeepSeek (OpenAI-compatible format)
                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data: "):
                            continue

                        data = line[6:]  # Strip "data: " prefix
                        if data.strip() == "[DONE]":
                            break

                        # Parse JSON chunk
                        try:
                            import json

                            chunk = json.loads(data)
                        except json.JSONDecodeError:
                            logger.warning("Failed to parse DeepSeek chunk: %s", data[:200])
                            continue

                        choices = chunk.get("choices", [])
                        if not choices:
                            continue

                        delta = choices[0].get("delta", {})
                        content = delta.get("content", "")
                        if content:
                            yield StreamDelta(text=content)

        except httpx.TimeoutException:
            raise UpstreamTimeoutError("DeepSeek did not respond in time") from None
        except httpx.ConnectError:
            raise ModelUnavailableError("Cannot connect to DeepSeek API") from None

    async def translate(self, params: TranslateParams) -> ModelResponse:
        """Non-streaming translation — collects all deltas."""
        parts: list[str] = []

        async for delta in self.translate_stream(params):
            parts.append(delta.text)

        return ModelResponse(
            translated_text="".join(parts),
            detected_lang=params.source_lang if params.source_lang != "auto" else "en",
            finish_reason="stop",
        )

    async def health_check(self) -> bool:
        """Quick connectivity check — sends a minimal request."""
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(5.0)) as client:
                response = await client.get(
                    f"{self._settings.deepseek_base_url.rstrip('/')}/v1/models",
                    headers=self._headers,
                )
                return response.status_code == 200
        except Exception:
            return False
