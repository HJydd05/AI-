"""Translation request/response models — aligned with shared-types/src/translate.ts."""

from pydantic import BaseModel, Field


class GlossaryPairInput(BaseModel):
    """A single glossary entry."""

    source: str = Field(..., min_length=1, max_length=200, description="Source term")
    target: str = Field(..., min_length=1, max_length=200, description="Target translation")


class TranslateRequest(BaseModel):
    """POST /api/translate request body."""

    text: str = Field(..., min_length=1, max_length=10000, description="Text to translate")
    source_lang: str = Field(default="auto", description="auto | en | zh")
    target_lang: str = Field(default="zh", description="zh | en")
    glossary: list[GlossaryPairInput] = Field(default_factory=list, description="Glossary terms")
    stream: bool = Field(default=True, description="Whether to use SSE streaming")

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
