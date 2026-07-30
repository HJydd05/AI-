"""Async document translation task manager.

Manages the full lifecycle of a document translation task:
  1. Create a ``document_task`` record in Supabase (status=pending)
  2. Launch an asyncio background task (status=processing)
  3. Translate each paragraph via the model adapter (non-streaming)
  4. Update progress after each paragraph
  5. On completion: join translated paragraphs → store in DB (status=completed)
  6. On failure: store error message (status=failed)

Design decisions:
  - Uses ``asyncio.create_task`` (not BackgroundTasks) so the upload endpoint
    returns immediately with a task_id.
  - 200ms delay between paragraphs to avoid API rate limits.
  - Single-paragraph failures are non-fatal — the original text is kept.
  - 10-minute overall timeout via ``asyncio.wait_for``.
  - If Supabase is not configured, tasks are tracked in-memory (dev fallback).
"""

import asyncio
import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from app.adapters import GlossaryPair, TranslateParams, get_adapter
from app.utils.supabase_client import get_supabase

logger = logging.getLogger(__name__)

# ── Constants ──────────────────────────────────────────────────────
PARAGRAPH_DELAY_SECONDS = 0.2       # 200ms between paragraphs
TASK_TIMEOUT_SECONDS = 600          # 10 minutes
PROGRESS_BATCH_SIZE = 1             # Update DB after every N paragraphs

# ── In-memory task store (fallback when Supabase is unavailable) ──
_memory_tasks: dict[str, dict[str, Any]] = {}


class TaskManager:
    """Manages document translation tasks — async background processing."""

    def __init__(self) -> None:
        self._adapter = get_adapter()

    # ── Task creation ──────────────────────────────────────────────

    async def create_task(
        self,
        user_id: str | None,
        file_name: str,
        file_type: str,
        file_size: int,
        extracted_text: str,
        paragraphs: list[str],
        target_lang: str = "zh",
        glossary_id: str | None = None,
    ) -> str:
        """Create a new document translation task and return its ID.

        Stores the task record in Supabase (if available) or in-memory.
        Does NOT start the translation — call ``start_translation`` after.
        """
        task_id = str(uuid.uuid4())

        record = {
            "id": task_id,
            "user_id": user_id,
            "file_name": file_name,
            "file_type": file_type,
            "file_size": file_size,
            "status": "pending",
            "progress": 0,
            "extracted_text": extracted_text,
            "translated_text": None,
            "error": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "completed_at": None,
        }

        supabase = get_supabase()
        if supabase:
            try:
                supabase.table("document_task").insert(record).execute()
                logger.info("Created task %s in Supabase", task_id)
            except Exception:
                logger.exception("Failed to create task in Supabase, falling back to memory")
                _memory_tasks[task_id] = record
        else:
            _memory_tasks[task_id] = record
            logger.info("Created task %s in memory (no Supabase)", task_id)

        return task_id

    # ── Start background translation ───────────────────────────────

    def start_translation(
        self,
        task_id: str,
        paragraphs: list[str],
        target_lang: str = "zh",
        glossary: list[GlossaryPair] | None = None,
    ) -> None:
        """Launch the async translation task. Returns immediately.

        The task runs in the background via asyncio.create_task.
        """
        asyncio.create_task(
            self._run_translation(task_id, paragraphs, target_lang, glossary or [])
        )

    async def _run_translation(
        self,
        task_id: str,
        paragraphs: list[str],
        target_lang: str,
        glossary: list[GlossaryPair],
    ) -> None:
        """Background coroutine — translate all paragraphs, update progress."""
        logger.info(
            "Starting translation task %s: %d paragraphs, target=%s",
            task_id,
            len(paragraphs),
            target_lang,
        )

        # Update status to processing
        await self._update_task(task_id, status="processing", progress=0)

        translated_parts: list[str] = []
        total = len(paragraphs)
        stats: dict[str, int] = {"success": 0, "fail": 0}

        try:
            # Run with overall timeout
            await asyncio.wait_for(
                self._translate_all(
                    task_id, paragraphs, target_lang, glossary,
                    translated_parts, total, stats,
                ),
                timeout=TASK_TIMEOUT_SECONDS,
            )

            # All done — join and store
            translated_text = "\n\n".join(translated_parts)
            await self._update_task(
                task_id,
                status="completed",
                progress=100,
                translated_text=translated_text,
                completed_at=datetime.now(timezone.utc).isoformat(),
            )
            logger.info(
                "Task %s completed: %d/%d paragraphs translated successfully",
                task_id,
                stats["success"],
                total,
            )

        except TimeoutError:
            logger.error("Task %s timed out after %d seconds", task_id, TASK_TIMEOUT_SECONDS)
            await self._update_task(
                task_id,
                status="failed",
                error=f"Task timed out after {TASK_TIMEOUT_SECONDS // 60} minutes",
                completed_at=datetime.now(timezone.utc).isoformat(),
            )
        except Exception as exc:
            logger.exception("Task %s failed unexpectedly", task_id)
            await self._update_task(
                task_id,
                status="failed",
                error=str(exc),
                completed_at=datetime.now(timezone.utc).isoformat(),
            )

    async def _translate_all(
        self,
        task_id: str,
        paragraphs: list[str],
        target_lang: str,
        glossary: list[GlossaryPair],
        translated_parts: list[str],
        total: int,
        stats: dict[str, int],
    ) -> None:
        """Translate each paragraph sequentially with delay and progress updates."""
        for i, paragraph in enumerate(paragraphs):
            try:
                params = TranslateParams(
                    text=paragraph,
                    source_lang="en",
                    target_lang=target_lang,
                    glossary=glossary,
                )
                response = await self._adapter.translate(params)
                translated_parts.append(response.translated_text)
                stats["success"] += 1
            except Exception as exc:
                logger.warning(
                    "Task %s: paragraph %d/%d failed — keeping original: %s",
                    task_id, i + 1, total, exc,
                )
                # Keep original text on failure — non-fatal
                translated_parts.append(paragraph)
                stats["fail"] += 1

            # Update progress
            progress = int((i + 1) / total * 100)
            if (i + 1) % PROGRESS_BATCH_SIZE == 0 or i == total - 1:
                await self._update_task(task_id, progress=progress)

            # Rate-limit delay (skip after last paragraph)
            if i < total - 1:
                await asyncio.sleep(PARAGRAPH_DELAY_SECONDS)

    # ── Task retrieval ─────────────────────────────────────────────

    async def get_task(self, task_id: str) -> dict[str, Any] | None:
        """Retrieve a task by ID. Returns None if not found."""
        supabase = get_supabase()
        if supabase:
            try:
                result = (
                    supabase.table("document_task")
                    .select("*")
                    .eq("id", task_id)
                    .single()
                    .execute()
                )
                return result.data
            except Exception:
                logger.exception("Failed to fetch task %s from Supabase", task_id)
                # Fall through to memory check

        return _memory_tasks.get(task_id)

    # ── Internal: update task record ───────────────────────────────

    async def _update_task(self, task_id: str, **updates: Any) -> None:
        """Update fields on a task record in Supabase or memory."""
        supabase = get_supabase()
        if supabase:
            try:
                supabase.table("document_task").update(updates).eq("id", task_id).execute()
                return
            except Exception:
                logger.exception("Failed to update task %s in Supabase", task_id)

        # Fallback: update in-memory
        if task_id in _memory_tasks:
            _memory_tasks[task_id].update(updates)


# Singleton
_task_manager: TaskManager | None = None


def get_task_manager() -> TaskManager:
    """Get or create the singleton TaskManager."""
    global _task_manager
    if _task_manager is None:
        _task_manager = TaskManager()
    return _task_manager
