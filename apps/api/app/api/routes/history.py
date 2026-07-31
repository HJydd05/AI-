"""Translation history routes.

The web app originally queried Supabase directly from the browser, which
required both the table to exist and an authenticated session — any gap
surfaced to the user as "加载历史记录失败". Serving history through the API
keeps a single code path that also works for guest sessions and for the
browser extension.

Endpoints:
  GET    /api/history   — list recent translations
  DELETE /api/history   — clear the caller's history
"""

import logging

from fastapi import APIRouter, Header, Query

from app.services import history_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("")
async def list_history(
    limit: int = Query(default=50, ge=1, le=50),
    x_user_id: str | None = Header(default=None),
):
    """List recent translations for the caller.

    Guests get their process-local history rather than an error, so the
    page renders an empty state instead of a failure banner.
    """
    entries = history_service.list_entries(x_user_id, limit)

    items = [
        {
            "id": str(e.get("id", "")),
            "source_text": e.get("source_text", ""),
            "translated_text": e.get("translated_text", ""),
            "source_lang": e.get("source_lang", ""),
            "target_lang": e.get("target_lang", ""),
            "type": e.get("type", "text"),
            "created_at": e.get("created_at"),
        }
        for e in entries
    ]
    return {"items": items, "total": len(items)}


@router.delete("")
async def clear_history(x_user_id: str | None = Header(default=None)):
    """Clear the caller's translation history."""
    removed = history_service.clear(x_user_id)
    logger.info("Cleared %d history entries for user %s", removed, x_user_id)
    return {"removed": removed}
