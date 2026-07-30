"""Document parsing service — extracts text from PDF, DOCX, and TXT files.

All formats produce a unified output: ``list[str]`` where each string is a
paragraph. The caller (task_manager) joins these for storage and iterates
them for per-paragraph translation.

Dependencies (already in requirements.txt):
  - PyMuPDF (fitz) for PDF
  - python-docx for Word
  - Built-in for TXT
"""

import io
import logging

from app.errors import ValidationError

logger = logging.getLogger(__name__)

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}

# MIME type → normalized file_type for DB storage
MIME_TO_TYPE: dict[str, str] = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "text/plain": "txt",
}

EXT_TO_TYPE: dict[str, str] = {
    ".pdf": "pdf",
    ".docx": "docx",
    ".txt": "txt",
}


class DocumentService:
    """Parses uploaded documents into paragraph lists."""

    def parse(self, file_bytes: bytes, file_type: str) -> list[str]:
        """Dispatch to the correct parser based on file_type.

        Args:
            file_bytes: Raw file content.
            file_type: One of 'pdf', 'docx', 'txt'.

        Returns:
            List of paragraph strings.

        Raises:
            ValidationError: If file_type is unsupported or parsing fails.
        """
        if len(file_bytes) > MAX_FILE_SIZE:
            raise ValidationError(
                f"File exceeds maximum size of {MAX_FILE_SIZE // (1024 * 1024)}MB",
                details={
                    "max_size_mb": MAX_FILE_SIZE // (1024 * 1024),
                    "actual_size_mb": round(len(file_bytes) / (1024 * 1024), 2),
                },
            )

        parser = {
            "pdf": self._parse_pdf,
            "docx": self._parse_docx,
            "txt": self._parse_txt,
        }.get(file_type)

        if parser is None:
            raise ValidationError(
                f"Unsupported file type: {file_type}. Allowed: pdf, docx, txt",
                details={"allowed": ["pdf", "docx", "txt"]},
            )

        try:
            paragraphs = parser(file_bytes)
        except ValidationError:
            raise
        except Exception as exc:
            logger.exception("Failed to parse %s document", file_type)
            raise ValidationError(
                f"Failed to parse {file_type} file: {exc}",
            ) from exc

        if not paragraphs:
            raise ValidationError("Document appears to be empty — no text content found")

        logger.info(
            "Parsed %s document: %d paragraphs, %d chars total",
            file_type,
            len(paragraphs),
            sum(len(p) for p in paragraphs),
        )
        return paragraphs

    # ── PDF (PyMuPDF / fitz) ──────────────────────────────────────

    def _parse_pdf(self, file_bytes: bytes) -> list[str]:
        """Extract text from PDF using PyMuPDF, preserving paragraph structure."""
        import fitz  # PyMuPDF

        paragraphs: list[str] = []
        doc = fitz.open(stream=file_bytes, filetype="pdf")

        for page_num in range(len(doc)):
            page = doc[page_num]
            # Extract text blocks — each block is roughly a paragraph
            blocks = page.get_text("blocks", sort=True)
            for block in blocks:
                # block = (x0, y0, x1, y1, text, block_no, block_type)
                text = block[4].strip() if len(block) > 4 else ""
                if text:
                    paragraphs.append(text)

        doc.close()

        # If blocks extraction yielded nothing, fall back to plain text
        if not paragraphs:
            doc = fitz.open(stream=file_bytes, filetype="pdf")
            for page_num in range(len(doc)):
                text = doc[page_num].get_text().strip()
                if text:
                    # Split by double newlines to get paragraphs
                    for para in text.split("\n\n"):
                        para = para.strip()
                        if para:
                            paragraphs.append(para)
            doc.close()

        return paragraphs

    # ── Word (python-docx) ────────────────────────────────────────

    def _parse_docx(self, file_bytes: bytes) -> list[str]:
        """Extract text from Word documents, paragraph by paragraph."""
        from docx import Document

        doc = Document(io.BytesIO(file_bytes))
        paragraphs: list[str] = []

        for para in doc.paragraphs:
            text = para.text.strip()
            if text:
                paragraphs.append(text)

        return paragraphs

    # ── TXT ───────────────────────────────────────────────────────

    def _parse_txt(self, file_bytes: bytes) -> list[str]:
        """Read plain text, splitting on blank lines into paragraphs."""
        # Try UTF-8 first, fall back to latin-1 for legacy files
        try:
            text = file_bytes.decode("utf-8")
        except UnicodeDecodeError:
            text = file_bytes.decode("latin-1")

        paragraphs: list[str] = []
        for para in text.split("\n\n"):
            para = para.strip()
            if para:
                # Normalize single newlines within a paragraph to spaces
                # (or keep as-is if it looks like intentional line breaks)
                normalized = para.replace("\r\n", "\n").replace("\r", "\n")
                paragraphs.append(normalized)

        return paragraphs


# Singleton
_document_service: DocumentService | None = None


def get_document_service() -> DocumentService:
    """Get or create the singleton DocumentService."""
    global _document_service
    if _document_service is None:
        _document_service = DocumentService()
    return _document_service
