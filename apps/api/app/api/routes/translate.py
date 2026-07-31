"""Translation route — POST /api/translate with SSE streaming support.

This is the core P0 endpoint. It:
  1. Validates the request body
  2. Calls TranslateService (which handles rate limit, quota, model call)
  3. For stream=true: wraps deltas in SSE format via StreamingResponse
  4. For stream=false: collects all deltas and returns a JSON response
"""

import json
import logging

from fastapi import APIRouter, Header, Request
from fastapi.responses import JSONResponse, StreamingResponse

from app.errors import AppError, ValidationError
from app.models.translate import TranslateRequest, TranslateResponse
from app.services import glossary_service, history_service
from app.services.translate_service import get_translate_service
from app.utils.lang import LANGUAGES, detect_lang
from app.utils.sse import format_sse_event

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["translate"])


@router.get("/languages")
async def list_languages():
    """List every language the translation engine supports.

    The frontend uses this to populate source/target dropdowns, so adding a
    language stays a backend-only change.
    """
    return {
        "items": [
            {
                "code": lang.code,
                "name_en": lang.name_en,
                "name_native": lang.name_native,
                "name_zh": lang.name_zh,
            }
            for lang in LANGUAGES
        ],
        "total": len(LANGUAGES),
    }


def _resolve_glossary(req: TranslateRequest, user_id: str | None) -> list[dict]:
    """Merge explicitly-passed terms with the user's saved glossary.

    Explicit terms win on conflict so a caller can always override.
    """
    explicit = [g.model_dump() for g in req.glossary]
    saved = [
        {"source": p.source, "target": p.target}
        for p in glossary_service.load_pairs_for_translation(user_id, req.text)
    ]

    seen = {item["source"].lower() for item in explicit}
    merged = explicit + [s for s in saved if s["source"].lower() not in seen]
    return merged


@router.post("/translate")
async def translate(
    req: TranslateRequest,
    request: Request,
    x_user_id: str | None = Header(default=None),
):
    """Translate text — SSE streaming (default) or JSON response.

    Set `stream: false` in the request body for a non-streaming response.
    """
    request_id = getattr(request.state, "request_id", "req_unknown")
    client_ip = request.client.host if request.client else "unknown"

    service = get_translate_service()
    glossary = _resolve_glossary(req, x_user_id)

    if req.stream:
        # ── SSE streaming ──────────────────────────────────────
        async def event_stream():
            full_text: list[str] = []
            try:
                async for chunk in service.translate_stream(
                    text=req.text,
                    source_lang=req.source_lang,
                    target_lang=req.target_lang,
                    glossary=glossary,
                    client_ip=client_ip,
                ):
                    full_text.append(chunk)
                    yield format_sse_event("delta", {"text": chunk})

                detected = (
                    req.source_lang
                    if req.source_lang != "auto"
                    else detect_lang(req.text)
                )
                translated = "".join(full_text)

                history_service.record(
                    user_id=x_user_id,
                    source_text=req.text,
                    translated_text=translated,
                    source_lang=detected,
                    target_lang=req.target_lang,
                    entry_type="text",
                )

                yield format_sse_event("done", {
                    "translated_text": translated,
                    "detected_lang": detected,
                    "request_id": request_id,
                })

            except AppError as exc:
                logger.warning("translate error [%s]: %s", exc.code.value, exc.message)
                yield format_sse_event("error", {
                    "code": exc.code.value,
                    "message": exc.message,
                })
            except Exception as exc:
                logger.exception("unexpected translate error")
                yield format_sse_event("error", {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected error occurred",
                })

        return StreamingResponse(
            event_stream(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",  # Disable Nginx buffering
            },
        )

    else:
        # ── Non-streaming JSON ─────────────────────────────────
        try:
            translated_text, detected_lang = await service.translate(
                text=req.text,
                source_lang=req.source_lang,
                target_lang=req.target_lang,
                glossary=glossary,
                client_ip=client_ip,
            )

            history_service.record(
                user_id=x_user_id,
                source_text=req.text,
                translated_text=translated_text,
                source_lang=detected_lang,
                target_lang=req.target_lang,
                entry_type="text",
            )

            return JSONResponse(
                content=TranslateResponse(
                    translated_text=translated_text,
                    detected_lang=detected_lang,
                    request_id=request_id,
                ).model_dump(),
            )

        except AppError as exc:
            return JSONResponse(
                status_code=exc.status_code,
                content=exc.to_dict(request_id=request_id),
            )
        except Exception:
            logger.exception("unexpected translate error")
            return JSONResponse(
                status_code=500,
                content={
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected error occurred",
                    "request_id": request_id,
                },
            )
