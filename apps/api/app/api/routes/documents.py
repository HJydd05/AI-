"""Document translation routes — upload, poll status, and export.

Full flow:
  1. POST   /api/documents          → upload file, parse, start async task
  2. GET    /api/documents/:id      → poll task status & progress
  3. GET    /api/documents/:id/export → download translated result (txt/md)

The upload endpoint parses the document synchronously (fast), creates a
task record, then launches a background asyncio task for the translation.
The client polls the status endpoint until status=completed.
"""

import logging
from datetime import datetime

from fastapi import APIRouter, Header, UploadFile, File, Form
from fastapi.responses import JSONResponse, Response

from app.errors import AppError, NotFoundError, ValidationError
from app.models.document import (
    DocumentTaskResponse,
    DocumentTaskStatus,
    DocumentUploadResponse,
)
from app.services.document_service import (
    EXT_TO_TYPE,
    MAX_FILE_SIZE,
    get_document_service,
)
from app.services import glossary_service
from app.services.task_manager import get_task_manager
from app.utils.lang import LANGUAGES, is_supported
from app.adapters import GlossaryPair

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/documents", tags=["documents"])


# ── POST /api/documents — upload & start translation ──────────────


@router.post("", response_model=DocumentUploadResponse, status_code=202)
async def upload_document(
    file: UploadFile = File(...),
    target_lang: str = Form(default="zh"),
    glossary_id: str | None = Form(default=None),
    x_user_id: str | None = Header(default=None),
):
    """Upload a document for translation.

    Accepts multipart/form-data with:
      - file: the document (PDF/DOCX/TXT, max 10MB)
      - target_lang: target language (default: zh)
      - glossary_id: optional glossary UUID to apply during translation

    Returns task_id immediately — translation runs in the background.
    Poll GET /api/documents/:id to track progress.
    """
    # ── Validate file extension ──────────────────────────────────
    filename = file.filename or ""
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    if ext not in EXT_TO_TYPE:
        raise ValidationError(
            f"Unsupported file type: {ext or '(none)'}. Allowed: {', '.join(sorted(EXT_TO_TYPE.keys()))}",
            details={"allowed": sorted(EXT_TO_TYPE.keys())},
        )

    file_type = EXT_TO_TYPE[ext]
    _validate_lang(target_lang, "target_lang")

    # ── Read & validate file size ────────────────────────────────
    file_bytes = await file.read()
    if len(file_bytes) == 0:
        raise ValidationError("File is empty")

    if len(file_bytes) > MAX_FILE_SIZE:
        raise ValidationError(
            f"File exceeds maximum size of {MAX_FILE_SIZE // (1024 * 1024)}MB",
            details={
                "max_size_mb": MAX_FILE_SIZE // (1024 * 1024),
                "actual_size_mb": round(len(file_bytes) / (1024 * 1024), 2),
            },
        )

    # ── Parse document ───────────────────────────────────────────
    doc_service = get_document_service()
    paragraphs = doc_service.parse(file_bytes, file_type)

    extracted_text = "\n\n".join(paragraphs)

    # ── Load the user's glossary ─────────────────────────────────
    # Applied automatically for any identified user — the frontend does not
    # need to opt in per upload. Only terms present in the document are sent
    # to the model, so a large glossary costs nothing on unrelated files.
    glossary_pairs: list[GlossaryPair] = glossary_service.load_pairs_for_translation(
        x_user_id, extracted_text
    )
    if glossary_pairs:
        logger.info(
            "Applying %d glossary term(s) to document %s",
            len(glossary_pairs), filename,
        )

    # ── Create task & start translation ──────────────────────────
    task_mgr = get_task_manager()
    task_id = await task_mgr.create_task(
        user_id=x_user_id,
        file_name=filename,
        file_type=file_type,
        file_size=len(file_bytes),
        extracted_text=extracted_text,
        paragraphs=paragraphs,
        target_lang=target_lang,
        glossary_id=glossary_id,
    )

    task_mgr.start_translation(
        task_id=task_id,
        paragraphs=paragraphs,
        target_lang=target_lang,
        glossary=glossary_pairs,
        user_id=x_user_id,
    )

    logger.info(
        "Document uploaded: file=%s type=%s size=%d paragraphs=%d task=%s",
        filename, file_type, len(file_bytes), len(paragraphs), task_id,
    )

    return DocumentUploadResponse(
        task_id=task_id,
        status=DocumentTaskStatus.PENDING,
    )


# ── GET /api/documents/:id — poll task status ─────────────────────


@router.get("/{task_id}", response_model=DocumentTaskResponse)
async def get_document(task_id: str):
    """Poll document translation status.

    Returns the full task record. ``extracted_text`` and ``translated_text``
    are only populated when status=completed.
    """
    task_mgr = get_task_manager()
    task = await task_mgr.get_task(task_id)

    if task is None:
        raise NotFoundError("Document task", task_id)

    return _build_task_response(task)


# ── GET /api/documents/:id/export — download result ───────────────


@router.get("/{task_id}/export")
async def export_document(task_id: str, format: str = "txt"):
    """Export translated document as a downloadable file.

    Formats:
      - txt: Original and translation interleaved (paragraph by paragraph)
      - md:  Two-column markdown table | Original | Translation |

    Returns a file download via Content-Disposition: attachment.
    """
    if format not in ("txt", "md"):
        raise ValidationError(
            f"Unsupported export format: {format}. Allowed: txt, md",
            details={"allowed": ["txt", "md"]},
        )

    task_mgr = get_task_manager()
    task = await task_mgr.get_task(task_id)

    if task is None:
        raise NotFoundError("Document task", task_id)

    status = task.get("status", "")
    if status != "completed":
        raise ValidationError(
            f"Task is not completed (current status: {status}). Export is only available for completed tasks.",
        )

    extracted_text = task.get("extracted_text") or ""
    translated_text = task.get("translated_text") or ""
    file_name = task.get("file_name", "document")

    # Base filename without extension
    base_name = file_name.rsplit(".", 1)[0] if "." in file_name else file_name

    if format == "txt":
        content = _format_txt(extracted_text, translated_text)
        media_type = "text/plain; charset=utf-8"
        download_name = f"{base_name}_bilingual.txt"
    else:
        content = _format_md(extracted_text, translated_text)
        media_type = "text/markdown; charset=utf-8"
        download_name = f"{base_name}_bilingual.md"

    return Response(
        content=content.encode("utf-8"),
        media_type=media_type,
        headers={
            "Content-Disposition": _content_disposition(download_name),
        },
    )


# ── Helpers ────────────────────────────────────────────────────────


def _content_disposition(filename: str) -> str:
    """Build an RFC 5987-safe Content-Disposition value.

    HTTP headers are latin-1 encoded. A non-ASCII filename (e.g. a Chinese
    document name) raises UnicodeEncodeError inside Starlette and surfaces
    as a 500, so we emit an ASCII-safe ``filename`` plus a percent-encoded
    UTF-8 ``filename*`` that modern browsers prefer.
    """
    from urllib.parse import quote

    ascii_name = filename.encode("ascii", "ignore").decode("ascii").strip()
    # Strip characters that would break header quoting.
    ascii_name = ascii_name.replace('"', "").replace("\\", "")
    # An all-CJK name reduces to just the extension (or nothing) — give it
    # a stable, meaningful fallback instead.
    if not ascii_name or ascii_name.startswith("."):
        suffix = ascii_name or ""
        ascii_name = f"translation{suffix}"

    encoded = quote(filename, safe="")
    return f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{encoded}"


def _build_task_response(task: dict) -> DocumentTaskResponse:
    """Convert a DB/memory task record to DocumentTaskResponse.

    Only include extracted_text and translated_text when status=completed.
    """
    status = task.get("status", "pending")
    is_completed = status == "completed"

    # Parse timestamps
    created_at = task.get("created_at")
    completed_at = task.get("completed_at")

    # Handle both ISO strings and datetime objects
    if isinstance(created_at, str):
        created_at = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
    if isinstance(completed_at, str) and completed_at:
        completed_at = datetime.fromisoformat(completed_at.replace("Z", "+00:00"))

    return DocumentTaskResponse(
        task_id=str(task.get("id", "")),
        file_name=task.get("file_name", ""),
        file_type=task.get("file_type", ""),
        status=DocumentTaskStatus(status),
        progress=task.get("progress", 0),
        extracted_text=task.get("extracted_text") if is_completed else None,
        translated_text=task.get("translated_text") if is_completed else None,
        error=task.get("error"),
        created_at=created_at or datetime.now(),
        completed_at=completed_at,
    )


def _format_txt(extracted: str, translated: str) -> str:
    """Format as interleaved original + translation (TXT)."""
    orig_paras = extracted.split("\n\n")
    trans_paras = translated.split("\n\n")

    lines: list[str] = []
    lines.append("=== Bilingual Translation ===")
    lines.append("")

    for i, orig in enumerate(orig_paras):
        lines.append(f"[Original {i + 1}]")
        lines.append(orig.strip())
        lines.append("")
        if i < len(trans_paras):
            lines.append(f"[Translation {i + 1}]")
            lines.append(trans_paras[i].strip())
            lines.append("")
        lines.append("-" * 60)
        lines.append("")

    return "\n".join(lines)


def _format_md(extracted: str, translated: str) -> str:
    """Format as a two-column markdown table."""
    orig_paras = extracted.split("\n\n")
    trans_paras = translated.split("\n\n")

    lines: list[str] = []
    lines.append("# Bilingual Translation")
    lines.append("")
    lines.append("| # | Original | Translation |")
    lines.append("|---|----------|-------------|")

    for i, orig in enumerate(orig_paras):
        # Escape pipe characters in cell content
        orig_clean = orig.strip().replace("|", "\\|").replace("\n", "<br>")
        trans_clean = ""
        if i < len(trans_paras):
            trans_clean = trans_paras[i].strip().replace("|", "\\|").replace("\n", "<br>")
        lines.append(f"| {i + 1} | {orig_clean} | {trans_clean} |")

    return "\n".join(lines)


def _validate_lang(code: str, field: str) -> str:
    """Reject unsupported language codes with a helpful error."""
    if code != "auto" and not is_supported(code):
        raise ValidationError(
            f"Unsupported {field}: {code}",
            details={"supported": [lang.code for lang in LANGUAGES]},
        )
    return code
