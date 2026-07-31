"""Application configuration via pydantic-settings.

Reads from environment variables / .env file. All settings have sensible
defaults for local development.
"""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# apps/api/.env — works regardless of CWD
_BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Central configuration — loaded from environment / .env."""

    model_config = SettingsConfigDict(
        env_file=str(_BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        protected_namespaces=("settings_",),
    )

    # ── Model provider selection ─────────────────────────────
    # Options: "auto" (detect from available keys), "deepseek", "gemini", "qwen"
    model_provider: str = "auto"

    # ── DeepSeek ──────────────────────────────────────────────
    deepseek_api_key: str = "sk-replace-with-your-deepseek-key"
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-chat"

    # ── Gemini (Google) ───────────────────────────────────────
    # Uses Google's OpenAI-compatible endpoint
    gemini_api_key: str = "replace-with-your-gemini-key"
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    gemini_model: str = "gemini-2.0-flash"

    # ── Qwen (Alibaba) ────────────────────────────────────────
    # Uses DashScope OpenAI-compatible endpoint (国内直连，无需代理)
    # Models: qwen-turbo (fast/cheap), qwen-plus (balanced), qwen-max (best)
    qwen_api_key: str = "sk-replace-with-your-qwen-key"
    qwen_base_url: str = "https://dashscope.aliyuncs.com/compatible-mode/v1"
    qwen_model: str = "qwen-turbo"

    # ── Supabase ──────────────────────────────────────────────
    supabase_url: str = ""
    supabase_service_role_key: str = ""

    # ── Storage backend ──────────────────────────────────────
    # Where persistent data (glossary / history / doc tasks) lives.
    #   "auto"   : use Supabase when configured AND reachable, else SQLite (default)
    #   "sqlite" : force local SQLite — fully offline, no overseas dependency
    #   "supabase": force Supabase — error out if it is unreachable
    # This project runs behind the GFW, so the recommended setting is "sqlite".
    storage_backend: str = "auto"

    # ── Rate limiting ─────────────────────────────────────────
    rate_limit_per_minute: int = 30
    guest_quota_per_month: int = 20000

    # ── Server ────────────────────────────────────────────────
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    api_sse_timeout: int = 120
    task_retention_hours: int = 24

    # ── Observability ─────────────────────────────────────────
    log_level: str = "info"
    enable_request_log: bool = True

    # ── CORS ──────────────────────────────────────────────────
    # Comma-separated list of allowed origins
    cors_origins: str = "http://localhost:3000,chrome-extension://*"

    # ── Network Proxy ─────────────────────────────────────────
    # For users behind GFW: set to your local proxy (e.g. http://127.0.0.1:7890)
    # Leave empty to disable proxy. Supports http:// and socks5://
    http_proxy: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse CORS origins into a list."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def proxy_url(self) -> str | None:
        """Return proxy URL or None."""
        return self.http_proxy or None


@lru_cache
def get_settings() -> Settings:
    """Cached settings singleton."""
    return Settings()
