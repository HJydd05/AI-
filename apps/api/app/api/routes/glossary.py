"""Glossary CRUD routes — manage user-specific translation term pairs.

Endpoints:
  GET    /api/glossary        — list all glossary entries for the user
  POST   /api/glossary        — add a new source→target term pair
  PUT    /api/glossary/:id    — update an existing term pair
  DELETE /api/glossary/:id    — delete a term pair

Authentication (MVP):
  Uses X-User-ID header to identify the user. No JWT validation yet.
  When Supabase Auth is wired in Phase 2, this will switch to JWT bearer.
"""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Header
from fastapi.responses import JSONResponse

from app.errors import AppError, NotFoundError, UnauthorizedError, ValidationError
from app.models.document import (
    GlossaryCreateRequest,
    GlossaryListResponse,
    GlossaryResponse,
    GlossaryUpdateRequest,
)
from app.utils.supabase_client import get_supabase

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/glossary", tags=["glossary"])

# ── In-memory store (fallback when Supabase is unavailable) ────────
_memory_glossary: dict[str, list[dict]] = {}


def _get_user_id(x_user_id: str | None) -> str:
    """Extract and validate user ID from X-User-ID header."""
    if not x_user_id:
        raise UnauthorizedError(
            "Missing X-User-ID header. Provide your user ID to manage glossary.",
        )
    return x_user_id


def _get_user_entries(user_id: str) -> list[dict]:
    """Get glossary entries for a user from Supabase or memory."""
    supabase = get_supabase()
    if supabase:
        try:
            result = (
                supabase.table("glossary")
                .select("*")
                .eq("user_id", user_id)
                .order("created_at", desc=False)
                .execute()
            )
            return result.data or []
        except Exception:
            logger.exception("Failed to fetch glossary from Supabase")
            return _memory_glossary.get(user_id, [])
    return _memory_glossary.get(user_id, [])


# ── Routes ─────────────────────────────────────────────────────────


@router.get("", response_model=GlossaryListResponse)
async def list_glossary(x_user_id: str | None = Header(default=None)):
    """List all glossary entries for the current user."""
    user_id = _get_user_id(x_user_id)
    entries = _get_user_entries(user_id)

    items = [
        GlossaryResponse(
            id=str(e["id"]),
            source_term=e["source_term"],
            target_term=e["target_term"],
            created_at=e["created_at"],
        )
        for e in entries
    ]
    return GlossaryListResponse(items=items, total=len(items))


@router.post("", response_model=GlossaryResponse, status_code=201)
async def create_glossary(
    req: GlossaryCreateRequest,
    x_user_id: str | None = Header(default=None),
):
    """Add a new glossary term pair."""
    user_id = _get_user_id(x_user_id)

    record = {
        "user_id": user_id,
        "source_term": req.source_term,
        "target_term": req.target_term,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    supabase = get_supabase()
    if supabase:
        try:
            result = (
                supabase.table("glossary")
                .insert(record)
                .execute()
            )
            data = result.data[0] if result.data else record
            data["id"] = str(data.get("id", ""))
        except Exception:
            logger.exception("Failed to create glossary entry in Supabase")
            # Fallback to memory
            import uuid

            record["id"] = str(uuid.uuid4())
            _memory_glossary.setdefault(user_id, []).append(record)
            data = record
    else:
        import uuid

        record["id"] = str(uuid.uuid4())
        _memory_glossary.setdefault(user_id, []).append(record)
        data = record

    logger.info("Created glossary entry for user %s: %s → %s", user_id, req.source_term, req.target_term)
    return GlossaryResponse(
        id=str(data["id"]),
        source_term=data["source_term"],
        target_term=data["target_term"],
        created_at=data["created_at"],
    )


@router.put("/{entry_id}", response_model=GlossaryResponse)
async def update_glossary(
    entry_id: str,
    req: GlossaryUpdateRequest,
    x_user_id: str | None = Header(default=None),
):
    """Update an existing glossary term pair."""
    user_id = _get_user_id(x_user_id)

    updates = {
        "source_term": req.source_term,
        "target_term": req.target_term,
    }

    supabase = get_supabase()
    if supabase:
        try:
            result = (
                supabase.table("glossary")
                .update(updates)
                .eq("id", entry_id)
                .eq("user_id", user_id)
                .execute()
            )
            if not result.data:
                raise NotFoundError(
                    "Glossary entry",
                    entry_id,
                )
            data = result.data[0]
            data["id"] = str(data["id"])
        except AppError:
            raise
        except Exception:
            logger.exception("Failed to update glossary entry in Supabase")
            raise NotFoundError("Glossary entry", entry_id)
    else:
        # Memory fallback
        entries = _memory_glossary.get(user_id, [])
        found = False
        for e in entries:
            if str(e.get("id")) == entry_id:
                e.update(updates)
                data = e
                found = True
                break
        if not found:
            raise NotFoundError("Glossary entry", entry_id)

    logger.info("Updated glossary entry %s for user %s", entry_id, user_id)
    return GlossaryResponse(
        id=str(data["id"]),
        source_term=data["source_term"],
        target_term=data["target_term"],
        created_at=data["created_at"],
    )


@router.delete("/{entry_id}", status_code=204)
async def delete_glossary(
    entry_id: str,
    x_user_id: str | None = Header(default=None),
):
    """Delete a glossary term pair."""
    user_id = _get_user_id(x_user_id)

    supabase = get_supabase()
    if supabase:
        try:
            result = (
                supabase.table("glossary")
                .delete()
                .eq("id", entry_id)
                .eq("user_id", user_id)
                .execute()
            )
            if not result.data:
                raise NotFoundError("Glossary entry", entry_id)
        except AppError:
            raise
        except Exception:
            logger.exception("Failed to delete glossary entry in Supabase")
            raise NotFoundError("Glossary entry", entry_id)
    else:
        # Memory fallback
        entries = _memory_glossary.get(user_id, [])
        original_len = len(entries)
        _memory_glossary[user_id] = [e for e in entries if str(e.get("id")) != entry_id]
        if len(_memory_glossary[user_id]) == original_len:
            raise NotFoundError("Glossary entry", entry_id)

    logger.info("Deleted glossary entry %s for user %s", entry_id, user_id)
    return JSONResponse(status_code=204, content=None)
