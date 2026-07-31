"""Translation service — orchestrates model adapter calls, rate limiting, and quota.

This is the single place where translation business logic lives.
Routes are thin; adapters are dumb I/O; this service ties them together.
"""

import logging
from collections.abc import AsyncIterator

from app.adapters import GlossaryPair, ModelAdapter, TranslateParams, get_adapter
from app.errors import QuotaExhaustedError
from app.utils.rate_limit import get_rate_limiter

logger = logging.getLogger(__name__)


class TranslateService:
    """Orchestrates translation: rate limit → quota check → model call → record."""

    def __init__(self, adapter: ModelAdapter | None = None) -> None:
        self._adapter = adapter or get_adapter()
        self._rate_limiter = get_rate_limiter()

    async def translate_stream(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        glossary: list[dict] | None,
        client_ip: str,
    ) -> AsyncIterator[str]:
        """Stream translation deltas. Handles rate limiting and quota.

        Yields text chunks for SSE wrapping by the route handler.
        """
        # 1. Rate limit check
        self._rate_limiter.check(client_ip)

        # 2. Quota check (MVP: simple character-based, in-memory)
        # TODO: Replace with Supabase-backed quota when auth is implemented
        self._check_quota(text, client_ip)

        # 3. Build params
        params = TranslateParams(
            text=text,
            source_lang=source_lang,
            target_lang=target_lang,
            glossary=[
                GlossaryPair(source=g["source"], target=g["target"])
                for g in (glossary or [])
            ],
        )

        # 4. Stream from model adapter
        logger.info(
            "translate_stream: lang=%s→%s text_len=%d ip=%s",
            source_lang,
            target_lang,
            len(text),
            client_ip,
        )

        async for delta in self._adapter.translate_stream(params):
            yield delta.text

    async def translate(
        self,
        text: str,
        source_lang: str,
        target_lang: str,
        glossary: list[dict] | None,
        client_ip: str,
    ) -> tuple[str, str]:
        """Non-streaming translation. Returns (translated_text, detected_lang)."""
        # Collect all deltas
        parts: list[str] = []
        async for chunk in self.translate_stream(
            text, source_lang, target_lang, glossary, client_ip
        ):
            parts.append(chunk)

        from app.utils.lang import detect_lang

        detected = source_lang if source_lang != "auto" else detect_lang(text)
        return "".join(parts), detected

    def _check_quota(self, text: str, client_ip: str) -> None:
        """Simple quota check — MVP uses character count per IP per month.

        For MVP-P0, we use a generous limit and skip persistence.
        When Supabase auth is wired in Phase 2, this will query user_profile.
        """
        from app.config import get_settings

        max_chars = get_settings().guest_quota_per_month
        if len(text) > max_chars:
            raise QuotaExhaustedError(
                f"Text exceeds maximum length of {max_chars} characters",
                details={"max_chars": max_chars, "text_length": len(text)},
            )


# Singleton
_translate_service: TranslateService | None = None


def get_translate_service() -> TranslateService:
    """Get or create the singleton TranslateService."""
    global _translate_service
    if _translate_service is None:
        _translate_service = TranslateService()
    return _translate_service
