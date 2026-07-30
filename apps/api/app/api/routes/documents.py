"""Document translation routes — stub implementation for P0.

Full document translation is P0.5 scope. These routes return 501 Not Implemented
for now so the frontend can build against the API contract.
"""

from fastapi import APIRouter, UploadFile, File
from fastapi.responses import JSONResponse

from app.errors import AppError, ValidationError
from app.models.document import DocumentUploadResponse

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.post("", response_model=DocumentUploadResponse, status_code=202)
async def upload_document(file: UploadFile = File(...)):
    """Upload a document for translation — P0.5 scope (stub)."""
    # Validate file type
    allowed_types = {"application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"}
    allowed_extensions = {".pdf", ".docx", ".txt"}

    filename = file.filename or ""
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    if ext not in allowed_extensions:
        raise ValidationError(
            f"Unsupported file type: {ext}. Allowed: {', '.join(allowed_extensions)}",
            details={"allowed": list(allowed_extensions)},
        )

    # P0.5: implement actual document processing
    return JSONResponse(
        status_code=501,
        content={
            "code": "NOT_IMPLEMENTED",
            "message": "Document translation is available in P0.5",
        },
    )


@router.get("/{task_id}")
async def get_document(task_id: str):
    """Poll document translation status — P0.5 scope (stub)."""
    return JSONResponse(
        status_code=501,
        content={
            "code": "NOT_IMPLEMENTED",
            "message": "Document translation is available in P0.5",
        },
    )


@router.get("/{task_id}/export")
async def export_document(task_id: str, format: str = "txt"):
    """Export translated document — P0.5 scope (stub)."""
    return JSONResponse(
        status_code=501,
        content={
            "code": "NOT_IMPLEMENTED",
            "message": "Document translation is available in P0.5",
        },
    )
