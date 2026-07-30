"""Document translation models — aligned with shared-types/src/document.ts."""

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class DocumentTaskStatus(str, Enum):
    """Document translation task lifecycle states."""

    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class DocumentUploadResponse(BaseModel):
    """POST /api/documents response."""

    task_id: str
    status: DocumentTaskStatus = DocumentTaskStatus.PENDING


class DocumentTaskResponse(BaseModel):
    """GET /api/documents/:id response."""

    task_id: str
    file_name: str
    file_type: str  # pdf | docx | txt
    status: DocumentTaskStatus
    progress: int = Field(default=0, ge=0, le=100)
    extracted_text: str | None = None
    translated_text: str | None = None
    error: str | None = None
    created_at: datetime
    completed_at: datetime | None = None


# ── Glossary models ────────────────────────────────────────────────


class GlossaryCreateRequest(BaseModel):
    """POST /api/glossary request body."""

    source_term: str = Field(..., min_length=1, max_length=200, description="Source term")
    target_term: str = Field(..., min_length=1, max_length=200, description="Translated term")


class GlossaryUpdateRequest(BaseModel):
    """PUT /api/glossary/:id request body."""

    source_term: str = Field(..., min_length=1, max_length=200, description="Source term")
    target_term: str = Field(..., min_length=1, max_length=200, description="Translated term")


class GlossaryResponse(BaseModel):
    """Single glossary entry."""

    id: str
    source_term: str
    target_term: str
    created_at: datetime


class GlossaryListResponse(BaseModel):
    """GET /api/glossary response — list of glossary entries."""

    items: list[GlossaryResponse]
    total: int
