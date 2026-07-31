"""
Storage selector — choose Supabase (cloud) or local SQLite for persistence.

The active backend is decided by ``STORAGE_BACKEND`` (see app.config):
  - "sqlite"   → local SQLite only (offline, GFW-safe) — recommended for this project
  - "supabase" → cloud only
  - "auto"     → Supabase when configured AND reachable, else local SQLite

In "auto" mode the reachability probe result is cached for a short TTL and
re-probed automatically. Business code calls ``using_supabase()`` and branches;
the SQLite implementation lives in :mod:`app.storage.sqlite_store`.
"""

from __future__ import annotations

import time

from app.config import get_settings
from app.utils.supabase_client import get_supabase

_REACHABLE: bool | None = None
_REACHABLE_TS: float = 0.0
_TTL_SECONDS = 60.0


def supabase_reachable() -> bool:
    """True if a Supabase client exists and a trivial query round-trips."""
    global _REACHABLE, _REACHABLE_TS
    now = time.time()
    if _REACHABLE is not None and (now - _REACHABLE_TS) < _TTL_SECONDS:
        return _REACHABLE

    sb = get_supabase()
    if sb is None:
        _REACHABLE, _REACHABLE_TS = False, now
        return False
    try:
        # ``glossary`` exists once migrations have run; a successful round-trip
        # proves the network path to Supabase works.
        sb.table("glossary").select("*").limit(1).execute()
        _REACHABLE, _REACHABLE_TS = True, now
        return True
    except Exception:
        _REACHABLE, _REACHABLE_TS = False, now
        return False


def using_supabase() -> bool:
    """True when persistence should go through Supabase.

    Honors the explicit ``STORAGE_BACKEND`` setting:
      - "sqlite"   → never use Supabase (offline / GFW-safe)
      - "supabase" → always use Supabase when configured
      - "auto"     → use Supabase only if configured AND reachable (default)
    """
    mode = get_settings().storage_backend.lower()
    if mode == "sqlite":
        return False
    if mode == "supabase":
        return get_supabase() is not None
    # "auto"
    return get_supabase() is not None and supabase_reachable()
