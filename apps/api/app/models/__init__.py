"""Pydantic models — mirror packages/shared-types for request/response validation."""

from app.models.document import DocumentUploadResponse, DocumentTaskResponse
from app.models.translate import GlossaryPairInput, TranslateRequest, TranslateResponse

__all__ = [
    "GlossaryPairInput",
    "TranslateRequest",
    "TranslateResponse",
    "DocumentUploadResponse",
    "DocumentTaskResponse",
]
