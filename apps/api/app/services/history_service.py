"""Translation history — write-behind recording and retrieval.

Previously nothing ever wrote to ``translation_history``, so the history
page had no data to show even once the table existed. Recording happens on
a best-effort basis: a history failure must never break a translation that
already succeeded.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from app.storage import using_supabase
from app.storage.sqlite_store import history_add, history_clear, history_list
from app.utils.supabase_client import get_supabase

logger = logging.getLogger(__name__)

_TABLE = "translation_history"

#: Guest traffic has no stable identity, so it is kept under this key.
GUEST_KEY = "__guest__"

#: Product spec: keep the most recent 50 entries per user.
MAX_ENTRIES = 50

#: Long inputs are truncated before storage — history is a browsing aid,
#: not an archive, and full documents would bloat the table.
MAX_TEXT_CHARS = 5000


def record(
    *,
    user_id: str | None,
    source_text: str,
    translated_text: str,
    source_lang: str,
    target_lang: str,
    entry_type: str = "text",
) -> None:
    """Persist one translation. Never raises — failures are logged only."""
    if not translated_text.strip():
        return

    key = user_id or GUEST_KEY
    entry = {
        "source_text": source_text[:MAX_TEXT_CHARS],
        "translated_text": translated_text[:MAX_TEXT_CHARS],
        "source_lang": source_lang,
        "target_lang": target_lang,
        "type": entry_type,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "id": str(uuid.uuid4()),
        "user_id": key,
    }

    if using_supabase() and user_id:
        supabase = get_supabase()
        try:
            supabase.table(_TABLE).insert(
                {**entry, "user_id": user_id}
            ).execute()
            return
        except Exception:
            logger.warning(
                "History write failed for user %s — falling back to SQLite",
                user_id,
                exc_info=True,
            )

    # Local SQLite fallback (also covers guest traffic).
    history_add(
        user_id=key,
        source_text=entry["source_text"],
        translated_text=entry["translated_text"],
        source_lang=source_lang,
        target_lang=target_lang,
        entry_type=entry_type,
        created_at=entry["created_at"],
        record_id=entry["id"],
    )


def list_entries(user_id: str | None, limit: int = MAX_ENTRIES) -> list[dict]:
    """Return the most recent entries for ``user_id``, newest first."""
    limit = max(1, min(limit, MAX_ENTRIES))

    if using_supabase() and user_id:
        supabase = get_supabase()
        try:
            result = (
                supabase.table(_TABLE)
                .select("*")
                .eq("user_id", user_id)
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
            return result.data or []
        except Exception:
            logger.warning(
                "History read failed for user %s — falling back to SQLite",
                user_id,
                exc_info=True,
            )

    return history_list(user_id or GUEST_KEY, limit)


def clear(user_id: str | None) -> int:
    """Delete all history for ``user_id``. Returns the number removed."""
    if using_supabase() and user_id:
        supabase = get_supabase()
        try:
            result = (
                supabase.table(_TABLE).delete().eq("user_id", user_id).execute()
            )
            return len(result.data or [])
        except Exception:
            logger.warning(
                "History clear failed for user %s", user_id, exc_info=True
            )

    return history_clear(user_id or GUEST_KEY)
