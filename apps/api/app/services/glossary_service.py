"""Glossary storage — shared by the CRUD routes and the translation pipeline.

Centralising the store here is what makes the glossary actually take effect:
previously the document route fetched a single entry by ``glossary_id`` while
the CRUD route kept its own in-memory dict, so user terms were never applied
to a translation.

Falls back to a process-local dict when Supabase is unavailable, so the
feature stays usable in local development.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from app.adapters import GlossaryPair
from app.storage import using_supabase
from app.storage.sqlite_store import (
    glossary_create,
    glossary_delete,
    glossary_list,
    glossary_update,
)
from app.utils.supabase_client import get_supabase

logger = logging.getLogger(__name__)

_TABLE = "glossary"

#: Hard cap on how many terms get injected into a single prompt. Beyond this
#: the glossary block starts to crowd out the source text and degrade quality.
MAX_TERMS_PER_REQUEST = 100


def list_entries(user_id: str) -> list[dict]:
    """Return all glossary entries for ``user_id``, oldest first."""
    if using_supabase():
        supabase = get_supabase()
        try:
            result = (
                supabase.table(_TABLE)
                .select("*")
                .eq("user_id", user_id)
                .order("created_at", desc=False)
                .execute()
            )
            return result.data or []
        except Exception:
            logger.warning(
                "Glossary read failed for user %s — falling back to SQLite",
                user_id,
                exc_info=True,
            )
    return glossary_list(user_id)


def create_entry(user_id: str, source_term: str, target_term: str) -> dict:
    """Insert a new term pair and return the stored record."""
    record = {
        "user_id": user_id,
        "source_term": source_term,
        "target_term": target_term,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    supabase = get_supabase()
    if using_supabase():
        try:
            result = supabase.table(_TABLE).insert(record).execute()
            if result.data:
                data = dict(result.data[0])
                data["id"] = str(data.get("id", ""))
                return data
        except Exception:
            logger.warning(
                "Glossary insert failed for user %s — falling back to SQLite",
                user_id,
                exc_info=True,
            )

    return glossary_create(user_id, source_term, target_term)


def update_entry(
    user_id: str,
    entry_id: str,
    source_term: str,
    target_term: str,
) -> dict | None:
    """Update a term pair. Returns ``None`` when the entry does not exist."""
    updates = {"source_term": source_term, "target_term": target_term}

    supabase = get_supabase()
    if using_supabase():
        try:
            result = (
                supabase.table(_TABLE)
                .update(updates)
                .eq("id", entry_id)
                .eq("user_id", user_id)
                .execute()
            )
            if result.data:
                data = dict(result.data[0])
                data["id"] = str(data["id"])
                return data
            return None
        except Exception:
            logger.warning(
                "Glossary update failed for %s — falling back to SQLite",
                entry_id,
                exc_info=True,
            )

    return glossary_update(user_id, entry_id, source_term, target_term)


def delete_entry(user_id: str, entry_id: str) -> bool:
    """Delete a term pair. Returns ``False`` when nothing was deleted."""
    supabase = get_supabase()
    if using_supabase():
        try:
            result = (
                supabase.table(_TABLE)
                .delete()
                .eq("id", entry_id)
                .eq("user_id", user_id)
                .execute()
            )
            return bool(result.data)
        except Exception:
            logger.warning(
                "Glossary delete failed for %s — falling back to SQLite",
                entry_id,
                exc_info=True,
            )

    return glossary_delete(user_id, entry_id)


# ── Translation integration ────────────────────────────────────────


def load_pairs_for_translation(
    user_id: str | None,
    text: str | None = None,
) -> list[GlossaryPair]:
    """Load the user's glossary as adapter-ready pairs.

    When ``text`` is supplied, only terms actually present in the text are
    returned. This keeps the prompt short on large documents and avoids
    diluting the model's attention with irrelevant mappings.
    """
    if not user_id:
        return []

    try:
        entries = list_entries(user_id)
    except Exception:
        logger.warning("Could not load glossary for user %s", user_id, exc_info=True)
        return []

    pairs: list[GlossaryPair] = []
    haystack = text.lower() if text else None

    for entry in entries:
        source = (entry.get("source_term") or "").strip()
        target = (entry.get("target_term") or "").strip()
        if not source or not target:
            continue
        if haystack is not None and source.lower() not in haystack:
            continue
        pairs.append(GlossaryPair(source=source, target=target))

    if len(pairs) > MAX_TERMS_PER_REQUEST:
        logger.info(
            "Glossary for user %s truncated from %d to %d terms",
            user_id, len(pairs), MAX_TERMS_PER_REQUEST,
        )
        pairs = pairs[:MAX_TERMS_PER_REQUEST]

    return pairs
