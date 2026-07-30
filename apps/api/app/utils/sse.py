"""SSE (Server-Sent Events) helpers — format events for StreamingResponse.

SSE format:
    event: <event_name>\n
    data: <json_string>\n\n
"""

import json
from collections.abc import AsyncIterator
from typing import Any


def format_sse_event(event: str, data: Any) -> str:
    """Format a single SSE event string.

    Args:
        event: Event name (e.g. "delta", "done", "error")
        data: Data payload (will be JSON-serialized if not a string)

    Returns:
        Properly formatted SSE event string with trailing \\n\\n
    """
    if not isinstance(data, str):
        data = json.dumps(data, ensure_ascii=False)
    return f"event: {event}\ndata: {data}\n\n"


async def sse_stream(
    deltas: AsyncIterator[str],
    *,
    request_id: str,
    detected_lang: str = "en",
) -> AsyncIterator[str]:
    """Wrap an async delta iterator into SSE-formatted strings.

    Yields "delta" events for each chunk, then a final "done" event.
    If an exception occurs, yields an "error" event instead.

    Usage:
        return StreamingResponse(
            sse_stream(delta_iter, request_id=req_id),
            media_type="text/event-stream",
        )
    """
    full_text: list[str] = []

    try:
        async for chunk in deltas:
            full_text.append(chunk)
            yield format_sse_event("delta", {"text": chunk})

        yield format_sse_event("done", {
            "translated_text": "".join(full_text),
            "detected_lang": detected_lang,
            "request_id": request_id,
        })

    except Exception as exc:
        # Map known AppErrors to their code; everything else is INTERNAL_ERROR
        from app.errors import AppError

        if isinstance(exc, AppError):
            code = exc.code.value
            message = exc.message
        else:
            code = "INTERNAL_ERROR"
            message = "An unexpected error occurred"

        yield format_sse_event("error", {"code": code, "message": message})
