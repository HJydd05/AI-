"""FastAPI application entry point.

Wires together: middleware → exception handlers → routes.

Run locally:
    cd apps/api
    uvicorn app.main:app --reload --port 8000
"""

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import documents, glossary, health, history, translate
from app.config import get_settings
from app.errors import AppError
from app.middleware import LoggingMiddleware, RequestIDMiddleware

# ── Logging ─────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)

# ── App ─────────────────────────────────────────────────────────
settings = get_settings()

app = FastAPI(
    title="AI Translation Assistant API",
    version="0.1.0",
    description="Backend for the AI English Translation Assistant — text & document translation via configurable model provider.",
    docs_url="/docs",
    redoc_url="/redoc",
)

# ── Middleware (order matters: outermost first) ─────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)
app.add_middleware(LoggingMiddleware)
app.add_middleware(RequestIDMiddleware)

# ── Exception handlers ──────────────────────────────────────────


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    """Convert AppError subclasses to structured JSON error responses."""
    request_id = getattr(request.state, "request_id", None)
    return JSONResponse(
        status_code=exc.status_code,
        content=exc.to_dict(request_id=request_id),
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all for unhandled exceptions — log and return 500."""
    request_id = getattr(request.state, "request_id", None)
    logger.exception("Unhandled exception [%s]: %s", request_id, exc)
    return JSONResponse(
        status_code=500,
        content={
            "code": "INTERNAL_ERROR",
            "message": "An unexpected error occurred",
            "request_id": request_id,
        },
    )


# ── Routes ──────────────────────────────────────────────────────
app.include_router(health.router)
app.include_router(translate.router)
app.include_router(documents.router)
app.include_router(glossary.router)
app.include_router(history.router)


# ── Startup ─────────────────────────────────────────────────────
@app.on_event("startup")
async def on_startup() -> None:
    """Log startup info."""
    logger.info(
        "AI Translation API starting — provider=%s, rate_limit=%d/min, port=%d",
        settings.model_provider,
        settings.rate_limit_per_minute,
        settings.api_port,
    )


@app.on_event("shutdown")
async def on_shutdown() -> None:
    """Log shutdown."""
    logger.info("AI Translation API shutting down")
