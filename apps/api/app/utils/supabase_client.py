"""Supabase client — singleton for server-side database access.

Uses the service_role_key which bypasses RLS, so all queries run with
full privileges. This is safe for backend-only use; never expose the
service_role_key to the frontend.

If Supabase is not configured (empty URL/key), `get_supabase()` returns
None and callers should handle the graceful-degradation path.
"""

import logging
from typing import Any

from app.config import get_settings

logger = logging.getLogger(__name__)

_client: Any | None = None
_initialized = False


def get_supabase() -> Any | None:
    """Return the singleton Supabase client, or None if not configured.

    The client is lazily initialized on first call. If SUPABASE_URL or
    SUPABASE_SERVICE_ROLE_KEY is empty, returns None.
    """
    global _client, _initialized

    if _initialized:
        return _client

    _initialized = True
    settings = get_settings()

    if not settings.supabase_url or not settings.supabase_service_role_key:
        logger.warning("Supabase not configured — DB operations will be unavailable")
        return None

    try:
        from supabase import create_client

        _client = create_client(
            settings.supabase_url,
            settings.supabase_service_role_key,
        )
        logger.info("Supabase client initialized: %s", settings.supabase_url)
    except Exception:
        logger.exception("Failed to initialize Supabase client")
        _client = None

    return _client


def is_supabase_available() -> bool:
    """Quick check — is Supabase configured and client ready?"""
    return get_supabase() is not None
