"""
Local SQLite store — offline / firewall-safe persistence fallback.

Used automatically by the services when Supabase is not reachable
(see :mod:`app.storage`). Data lives in ``apps/api/data/app.db`` and survives
process restarts, unlike the old in-memory dicts.

Uses the stdlib ``sqlite3`` (no extra dependency). Each public function opens
its own connection guarded by a lock, so it is safe under the async event loop
and any worker model used by uvicorn.
"""

from __future__ import annotations

import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path

_BASE_DIR = Path(__file__).resolve().parent.parent.parent  # apps/api
_DB_DIR = _BASE_DIR / "data"
_DB_PATH = _DB_DIR / "app.db"

_LOCK = threading.Lock()

# Mirror of the Supabase schema so behaviour matches when we switch stores.
_MAX_HISTORY = 50

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS glossary (
    id          TEXT PRIMARY KEY,
    user_id     TEXT,
    source_term TEXT NOT NULL,
    target_term TEXT NOT NULL,
    created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS translation_history (
    id             TEXT PRIMARY KEY,
    user_id        TEXT,
    source_text    TEXT,
    translated_text TEXT,
    source_lang    TEXT,
    target_lang    TEXT,
    type           TEXT,
    created_at     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS document_task (
    id             TEXT PRIMARY KEY,
    user_id        TEXT,
    file_name      TEXT,
    file_type      TEXT,
    file_size      INTEGER,
    target_lang    TEXT,
    status         TEXT,
    progress       INTEGER,
    extracted_text TEXT,
    translated_text TEXT,
    error          TEXT,
    created_at     TEXT,
    completed_at   TEXT
);
"""

def _connect() -> sqlite3.Connection:
    _DB_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(_DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _ensure_init() -> None:
    """Create tables on first use, and self-heal if the DB file vanished.

    We check ``sqlite_master`` instead of trusting an in-memory flag, so the
    store keeps working even if ``app.db`` is deleted or replaced while the
    process is running.
    """
    with _LOCK:
        conn = _connect()
        try:
            cur = conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='glossary'"
            )
            if cur.fetchone() is None:
                conn.executescript(_SCHEMA_SQL)
        finally:
            conn.close()


def _row_to_dict(row: sqlite3.Row) -> dict:
    return {k: row[k] for k in row.keys()}


# ── Glossary ────────────────────────────────────────────────────────────


def glossary_list(user_id: str) -> list[dict]:
    _ensure_init()
    with _LOCK, _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM glossary WHERE user_id=? ORDER BY created_at ASC",
            (user_id,),
        ).fetchall()
    return [_row_to_dict(r) for r in rows]


def glossary_create(user_id: str, source_term: str, target_term: str) -> dict:
    _ensure_init()
    rid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    with _LOCK, _connect() as conn:
        conn.execute(
            "INSERT INTO glossary (id, user_id, source_term, target_term, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (rid, user_id, source_term, target_term, now),
        )
    return {
        "id": rid,
        "user_id": user_id,
        "source_term": source_term,
        "target_term": target_term,
        "created_at": now,
    }


def glossary_update(
    user_id: str, entry_id: str, source_term: str, target_term: str
) -> dict | None:
    _ensure_init()
    with _LOCK, _connect() as conn:
        cur = conn.execute(
            "UPDATE glossary SET source_term=?, target_term=? WHERE id=? AND user_id=?",
            (source_term, target_term, entry_id, user_id),
        )
        if cur.rowcount == 0:
            return None
        row = conn.execute("SELECT * FROM glossary WHERE id=?", (entry_id,)).fetchone()
        return _row_to_dict(row) if row else None


def glossary_delete(user_id: str, entry_id: str) -> bool:
    _ensure_init()
    with _LOCK, _connect() as conn:
        cur = conn.execute(
            "DELETE FROM glossary WHERE id=? AND user_id=?",
            (entry_id, user_id),
        )
        return cur.rowcount > 0


# ── Translation history ─────────────────────────────────────────────────


def history_add(
    user_id: str,
    source_text: str,
    translated_text: str,
    source_lang: str,
    target_lang: str,
    entry_type: str,
    created_at: str,
    record_id: str,
) -> None:
    _ensure_init()
    with _LOCK, _connect() as conn:
        conn.execute(
            "INSERT INTO translation_history "
            "(id, user_id, source_text, translated_text, source_lang, target_lang, type, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                record_id,
                user_id,
                source_text,
                translated_text,
                source_lang,
                target_lang,
                entry_type,
                created_at,
            ),
        )
        # Enforce the 50-entry cap per user.
        conn.execute(
            "DELETE FROM translation_history "
            "WHERE user_id=? AND id NOT IN ("
            "  SELECT id FROM translation_history WHERE user_id=? "
            "  ORDER BY created_at DESC LIMIT ?)",
            (user_id, user_id, _MAX_HISTORY),
        )


def history_list(user_id: str, limit: int) -> list[dict]:
    _ensure_init()
    with _LOCK, _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM translation_history WHERE user_id=? "
            "ORDER BY created_at DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
    return [_row_to_dict(r) for r in rows]


def history_clear(user_id: str) -> int:
    _ensure_init()
    with _LOCK, _connect() as conn:
        cur = conn.execute(
            "DELETE FROM translation_history WHERE user_id=?", (user_id,)
        )
        return cur.rowcount


# ── Document tasks ──────────────────────────────────────────────────────


def doc_create(record: dict) -> None:
    _ensure_init()
    with _LOCK, _connect() as conn:
        conn.execute(
            "INSERT INTO document_task "
            "(id, user_id, file_name, file_type, file_size, target_lang, "
            " status, progress, extracted_text, translated_text, error, created_at, completed_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                record.get("id"),
                record.get("user_id"),
                record.get("file_name"),
                record.get("file_type"),
                record.get("file_size"),
                record.get("target_lang"),
                record.get("status"),
                record.get("progress"),
                record.get("extracted_text"),
                record.get("translated_text"),
                record.get("error"),
                record.get("created_at"),
                record.get("completed_at"),
            ),
        )


def doc_update(task_id: str, updates: dict) -> None:
    _ensure_init()
    if not updates:
        return
    set_clause = ", ".join(f"{k}=?" for k in updates)
    with _LOCK, _connect() as conn:
        conn.execute(
            f"UPDATE document_task SET {set_clause} WHERE id=?",
            (*updates.values(), task_id),
        )


def doc_get(task_id: str) -> dict | None:
    _ensure_init()
    with _LOCK, _connect() as conn:
        row = conn.execute(
            "SELECT * FROM document_task WHERE id=?", (task_id,)
        ).fetchone()
        return _row_to_dict(row) if row else None
