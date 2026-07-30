"""Simple in-memory rate limiter — sliding window per IP.

MVP uses in-memory tracking (single process). For multi-process deployment,
swap with Redis-based limiter. The interface stays the same.
"""

import time
from collections import defaultdict, deque

from app.config import get_settings
from app.errors import RateLimitedError


class RateLimiter:
    """Sliding window rate limiter — tracks request timestamps per IP."""

    def __init__(self) -> None:
        self._requests: dict[str, deque[float]] = defaultdict(deque)
        self._max_requests = get_settings().rate_limit_per_minute
        self._window_seconds = 60.0

    def check(self, client_ip: str) -> None:
        """Raise RateLimitedError if IP exceeded the limit. Otherwise record the request."""
        now = time.monotonic()
        window = self._window_seconds

        # Prune old entries
        ip_queue = self._requests[client_ip]
        while ip_queue and ip_queue[0] <= now - window:
            ip_queue.popleft()

        if len(ip_queue) >= self._max_requests:
            retry_after = int(window - (now - ip_queue[0]))
            raise RateLimitedError(
                details={"retry_after_seconds": max(retry_after, 1)},
            )

        ip_queue.append(now)

    def remaining(self, client_ip: str) -> int:
        """How many requests are left in the current window."""
        now = time.monotonic()
        ip_queue = self._requests[client_ip]
        while ip_queue and ip_queue[0] <= now - self._window_seconds:
            ip_queue.popleft()
        return max(self._max_requests - len(ip_queue), 0)


# Singleton — shared across all requests in the process
_rate_limiter = RateLimiter()


def get_rate_limiter() -> RateLimiter:
    """Get the singleton rate limiter instance."""
    return _rate_limiter
