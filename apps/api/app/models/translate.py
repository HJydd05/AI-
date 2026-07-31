"""Translation request/response models — aligned with shared-types/src/translate.ts."""

from pydantic import BaseModel, Field, field_validator


class GlossaryPairInput(BaseModel):
    """A single glossary entry."""

    source: str = Field(..., min_length=1, max_length=200, description="Source term")
    target: str = Field(..., min_length=1, max_length=200, description="Target translation")


class TranslateRequest(BaseModel):
    """POST /api/translate request body."""

    text: str = Field(..., min_length=1, max_length=10000, description="Text to translate")
    source_lang: str = Field(
        default="auto",
        description="'auto' or any code from GET /api/languages",
    )
    target_lang: str = Field(
        default="zh",
        description="Any code from GET /api/languages",
    )
    glossary: list[GlossaryPairInput] = Field(
        default_factory=list,
        description=(
            "Explicit glossary terms. When omitted, the caller's saved "
            "glossary is applied automatically via the X-User-ID header."
        ),
    )
    stream: bool = Field(default=True, description="Whether to use SSE streaming")

    @field_validator("source_lang", "target_lang")
    @classmethod
    def _check_lang(cls, value: str, info) -> str:
        """Reject unknown language codes early with the supported list."""
        from app.utils.lang import LANGUAGES, is_supported

        if value == "auto" and info.field_name == "source_lang":
            return value
        if not is_supported(value):
            supported = ", ".join(lang.code for lang in LANGUAGES)
            raise ValueError(
                f"Unsupported language '{value}'. Supported: {supported}"
            )
        return value

    model_config = {
        "json_schema_extra": {
            "example": {
                "text": "Hello, world!",
                "source_lang": "auto",
                "target_lang": "zh",
                "stream": True,
            }
        }
    }


class TranslateResponse(BaseModel):
    """Non-streaming response (stream=false)."""

    translated_text: str
    detected_lang: str = "en"
    request_id: str
