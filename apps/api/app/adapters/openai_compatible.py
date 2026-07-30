"""OpenAI-compatible adapter base — shared logic for all providers using the
/v1/chat/completions API format (DeepSeek, Gemini, OpenAI, etc.).

Each concrete adapter (DeepSeekAdapter, GeminiAdapter) only needs to:
  1. Set the base URL, API key, and model name in __init__
  2. Optionally override health_check() if the provider has a different endpoint
"""

import json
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
from app.errors import ModelUnavailableError, UpstreamTimeoutError

logger = logging.getLogger(__name__)

# ── Prompt templates (shared across all providers) ──────────────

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
    entries = "\n".join(f'  - "{g.source}" -> "{g.target}"' for g in glossary)
    return f"\n\n--- Glossary (use these exact translations) ---\n{entries}\n--- End Glossary ---"


class OpenAICompatibleAdapter(ModelAdapter):
    """Base adapter for any provider using the OpenAI /v1/chat/completions format.

    Subclasses set: provider_name, base_url, api_key, model, sse_timeout
    """

    provider_name: str = "openai-compatible"

    def __init__(
        self,
        *,
        base_url: str,
        api_key: str,
        model: str,
        sse_timeout: int = 120,
        endpoint_path: str = "/v1/chat/completions",
        proxy: str | None = None,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key
        self._model = model
        self._endpoint = f"{self._base_url}{endpoint_path}"
        self._headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        self._timeout = httpx.Timeout(
            connect=30.0,
            read=float(sse_timeout),
            write=30.0,
            pool=30.0,
        )
        self._proxy = proxy

    def _build_payload(self, params: TranslateParams, *, stream: bool) -> dict:
        """Build the OpenAI-compatible request payload."""
        system_prompt = _build_system_prompt(params.source_lang, params.target_lang)
        user_content = params.text + _build_glossary_instruction(params.glossary)

        return {
            "model": self._model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
            "stream": stream,
            "temperature": 0.3,
            "max_tokens": 4096,
        }

    async def translate_stream(self, params: TranslateParams) -> AsyncIterator[StreamDelta]:
        """Stream translation deltas via OpenAI-compatible SSE."""
        payload = self._build_payload(params, stream=True)

        logger.info(
            "%s translate_stream: endpoint=%s model=%s text_len=%d",
            self.provider_name,
            self._endpoint,
            self._model,
            len(params.text),
        )

        try:
            async with httpx.AsyncClient(
                timeout=self._timeout,
                proxy=self._proxy,
            ) as client:
                async with client.stream(
                    "POST", self._endpoint, headers=self._headers, json=payload
                ) as response:
                    if response.status_code != 200:
                        body = await response.aread()
                        logger.error(
                            "%s API error: status=%d body=%s",
                            self.provider_name,
                            response.status_code,
                            body[:500],
                        )
                        raise ModelUnavailableError(
                            "Translation model returned an error",
                            details={"upstream_status": response.status_code},
                        )

                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data: "):
                            continue

                        data = line[6:]
                        if data.strip() == "[DONE]":
                            break

                        try:
                            chunk = json.loads(data)
                        except json.JSONDecodeError:
                            logger.warning(
                                "Failed to parse %s chunk: %s",
                                self.provider_name,
                                data[:200],
                            )
                            continue

                        choices = chunk.get("choices", [])
                        if not choices:
                            continue

                        delta = choices[0].get("delta", {})
                        content = delta.get("content", "")
                        if content:
                            yield StreamDelta(text=content)

        except httpx.TimeoutException:
            raise UpstreamTimeoutError(
                f"{self.provider_name} did not respond in time"
            ) from None
        except httpx.ConnectError:
            raise ModelUnavailableError(
                f"Cannot connect to {self.provider_name} API"
            ) from None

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
        """Quick connectivity check via /v1/models endpoint."""
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(10.0),
                proxy=self._proxy,
            ) as client:
                response = await client.get(
                    f"{self._base_url}/v1/models",
                    headers=self._headers,
                )
                return response.status_code == 200
        except Exception:
            return False
