"""Translation route — POST /api/translate with SSE streaming support.

This is the core P0 endpoint. It:
  1. Validates the request body
  2. Calls TranslateService (which handles rate limit, quota, model call)
  3. For stream=true: wraps deltas in SSE format via StreamingResponse
  4. For stream=false: collects all deltas and returns a JSON response
"""

import json
import logging

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, StreamingResponse

from app.errors import AppError, ValidationError
from app.models.translate import TranslateRequest, TranslateResponse
from app.services.translate_service import get_translate_service
from app.utils.sse import format_sse_event

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["translate"])


@router.post("/translate")
async def translate(req: TranslateRequest, request: Request):
    """Translate text — SSE streaming (default) or JSON response.

    Set `stream: false` in the request body for a non-streaming response.
    """
    request_id = getattr(request.state, "request_id", "req_unknown")
    client_ip = request.client.host if request.client else "unknown"

    service = get_translate_service()

    if req.stream:
        # ── SSE streaming ──────────────────────────────────────
        async def event_stream():
            full_text: list[str] = []
            try:
                async for chunk in service.translate_stream(
                    text=req.text,
                    source_lang=req.source_lang,
                    target_lang=req.target_lang,
                    glossary=[g.model_dump() for g in req.glossary],
                    client_ip=client_ip,
                ):
                    full_text.append(chunk)
                    yield format_sse_event("delta", {"text": chunk})

                detected = req.source_lang if req.source_lang != "auto" else "en"
                yield format_sse_event("done", {
                    "translated_text": "".join(full_text),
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
                glossary=[g.model_dump() for g in req.glossary],
                client_ip=client_ip,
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
