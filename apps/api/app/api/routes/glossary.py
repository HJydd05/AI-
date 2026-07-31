"""Glossary CRUD routes — manage user-specific translation term pairs.

Endpoints:
  GET    /api/glossary        — list all glossary entries for the user
  POST   /api/glossary        — add a new source→target term pair
  PUT    /api/glossary/:id    — update an existing term pair
  DELETE /api/glossary/:id    — delete a term pair

Storage lives in app.services.glossary_service, which is also what the
translation pipeline reads from — that shared path is what makes user terms
actually apply to translations.

Authentication (MVP):
  Uses X-User-ID header to identify the user. No JWT validation yet.
  When Supabase Auth is wired in Phase 2, this will switch to JWT bearer.
"""

import logging

from fastapi import APIRouter, Header, Response

from app.errors import NotFoundError, UnauthorizedError
from app.models.document import (
    GlossaryCreateRequest,
    GlossaryListResponse,
    GlossaryResponse,
    GlossaryUpdateRequest,
)
from app.services import glossary_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/glossary", tags=["glossary"])


def _get_user_id(x_user_id: str | None) -> str:
    """Extract and validate user ID from X-User-ID header."""
    if not x_user_id:
        raise UnauthorizedError(
            "Missing X-User-ID header. Provide your user ID to manage glossary.",
        )
    return x_user_id


def _to_response(entry: dict) -> GlossaryResponse:
    return GlossaryResponse(
        id=str(entry["id"]),
        source_term=entry["source_term"],
        target_term=entry["target_term"],
        created_at=entry["created_at"],
    )


# ── Routes ─────────────────────────────────────────────────────────


@router.get("", response_model=GlossaryListResponse)
async def list_glossary(x_user_id: str | None = Header(default=None)):
    """List all glossary entries for the current user."""
    user_id = _get_user_id(x_user_id)
    entries = glossary_service.list_entries(user_id)
    items = [_to_response(e) for e in entries]
    return GlossaryListResponse(items=items, total=len(items))


@router.post("", response_model=GlossaryResponse, status_code=201)
async def create_glossary(
    req: GlossaryCreateRequest,
    x_user_id: str | None = Header(default=None),
):
    """Add a new glossary term pair."""
    user_id = _get_user_id(x_user_id)
    entry = glossary_service.create_entry(
        user_id, req.source_term, req.target_term
    )
    logger.info(
        "Created glossary entry for user %s: %s → %s",
        user_id, req.source_term, req.target_term,
    )
    return _to_response(entry)


@router.put("/{entry_id}", response_model=GlossaryResponse)
async def update_glossary(
    entry_id: str,
    req: GlossaryUpdateRequest,
    x_user_id: str | None = Header(default=None),
):
    """Update an existing glossary term pair."""
    user_id = _get_user_id(x_user_id)
    entry = glossary_service.update_entry(
        user_id, entry_id, req.source_term, req.target_term
    )
    if entry is None:
        raise NotFoundError("Glossary entry", entry_id)

    logger.info("Updated glossary entry %s for user %s", entry_id, user_id)
    return _to_response(entry)


@router.delete("/{entry_id}", status_code=204)
async def delete_glossary(
    entry_id: str,
    x_user_id: str | None = Header(default=None),
):
    """Delete a glossary term pair."""
    user_id = _get_user_id(x_user_id)
    if not glossary_service.delete_entry(user_id, entry_id):
        raise NotFoundError("Glossary entry", entry_id)

    logger.info("Deleted glossary entry %s for user %s", entry_id, user_id)
    return Response(status_code=204)
