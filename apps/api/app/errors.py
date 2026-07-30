"""Typed error hierarchy — maps domain errors to HTTP responses and SSE error events.

Each error carries an `code` (matching `ApiErrorCode` in shared-types) and an
HTTP status, so route handlers and middleware can translate uniformly.
"""

from enum import Enum


class ApiErrorCode(str, Enum):
    """Error codes shared with the frontend (see packages/shared-types)."""

    VALIDATION_ERROR = "VALIDATION_ERROR"
    UNAUTHORIZED = "UNAUTHORIZED"
    FORBIDDEN = "FORBIDDEN"
    NOT_FOUND = "NOT_FOUND"
    CONFLICT = "CONFLICT"
    RATE_LIMITED = "RATE_LIMITED"
    QUOTA_EXHAUSTED = "QUOTA_EXHAUSTED"
    MODEL_UNAVAILABLE = "MODEL_UNAVAILABLE"
    UPSTREAM_TIMEOUT = "UPSTREAM_TIMEOUT"
    INTERNAL_ERROR = "INTERNAL_ERROR"


# ── HTTP status mapping ─────────────────────────────────────────
_STATUS_MAP: dict[ApiErrorCode, int] = {
    ApiErrorCode.VALIDATION_ERROR: 422,
    ApiErrorCode.UNAUTHORIZED: 401,
    ApiErrorCode.FORBIDDEN: 403,
    ApiErrorCode.NOT_FOUND: 404,
    ApiErrorCode.CONFLICT: 409,
    ApiErrorCode.RATE_LIMITED: 429,
    ApiErrorCode.QUOTA_EXHAUSTED: 402,
    ApiErrorCode.MODEL_UNAVAILABLE: 503,
    ApiErrorCode.UPSTREAM_TIMEOUT: 504,
    ApiErrorCode.INTERNAL_ERROR: 500,
}


class AppError(Exception):
    """Base application error — all domain errors extend this."""

    code: ApiErrorCode = ApiErrorCode.INTERNAL_ERROR
    message: str = "Internal server error"
    status_code: int = 500
    details: dict | None = None

    def __init__(
        self,
        message: str | None = None,
        *,
        code: ApiErrorCode | None = None,
        details: dict | None = None,
    ) -> None:
        self.message = message or self.__class__.message
        if code is not None:
            self.code = code
        self.status_code = _STATUS_MAP.get(self.code, 500)
        self.details = details
        super().__init__(self.message)

    def to_dict(self, request_id: str | None = None) -> dict:
        """Serialize to the API error response format."""
        payload: dict = {
            "code": self.code.value,
            "message": self.message,
        }
        if request_id:
            payload["request_id"] = request_id
        if self.details:
            payload["details"] = self.details
        return payload


# ── Concrete errors ─────────────────────────────────────────────


class ValidationError(AppError):
    code = ApiErrorCode.VALIDATION_ERROR
    message = "Validation failed"
    status_code = 422


class UnauthorizedError(AppError):
    code = ApiErrorCode.UNAUTHORIZED
    message = "Authentication required"
    status_code = 401


class RateLimitedError(AppError):
    code = ApiErrorCode.RATE_LIMITED
    message = "Too many requests, please slow down"
    status_code = 429


class QuotaExhaustedError(AppError):
    code = ApiErrorCode.QUOTA_EXHAUSTED
    message = "Monthly quota exhausted"
    status_code = 402


class ModelUnavailableError(AppError):
    code = ApiErrorCode.MODEL_UNAVAILABLE
    message = "Translation service unavailable, please retry"
    status_code = 503


class UpstreamTimeoutError(AppError):
    code = ApiErrorCode.UPSTREAM_TIMEOUT
    message = "Upstream model timed out"
    status_code = 504


class NotFoundError(AppError):
    code = ApiErrorCode.NOT_FOUND
    message = "Resource not found"
    status_code = 404

    def __init__(self, resource: str = "", resource_id: str = "", *, details: dict | None = None) -> None:
        """NotFoundError(resource, resource_id) → '{resource} not found: {resource_id}'."""
        if resource and resource_id:
            msg = f"{resource} not found: {resource_id}"
        elif resource:
            msg = resource
        else:
            msg = self.__class__.message
        super().__init__(msg, details=details)
