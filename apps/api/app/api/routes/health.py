"""Health check routes — GET /health and GET /ready."""

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    """Lightweight health response."""

    status: str = "ok"
    version: str = "0.1.0"


class ReadyResponse(BaseModel):
    """Readiness response — includes dependency checks."""

    status: str
    model_provider: str
    model_ok: bool
    supabase: bool


@router.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    """Liveness probe — always returns 200 if the process is running."""
    return HealthResponse()


@router.get("/ready", response_model=ReadyResponse)
async def ready() -> ReadyResponse:
    """Readiness probe — checks model provider connectivity.

    Supabase check is skipped if not configured.
    """
    from app.adapters import get_adapter
    from app.config import get_settings

    settings = get_settings()
    adapter = get_adapter()

    model_ok = await adapter.health_check()

    supabase_ok = True  # MVP: skip if not configured
    if settings.supabase_url:
        # TODO: actual Supabase health check
        supabase_ok = True

    all_ok = model_ok and supabase_ok
    return ReadyResponse(
        status="ready" if all_ok else "degraded",
        model_provider=adapter.provider_name,
        model_ok=model_ok,
        supabase=supabase_ok,
    )
