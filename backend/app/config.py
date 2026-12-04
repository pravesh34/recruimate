"""Application configuration loaded from environment variables (12-factor)."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BASE_DIR.parent / ".env", BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "RecruiMate"
    environment: str = "development"
    database_url: str = f"sqlite:///{BASE_DIR / 'data' / 'recruimate.db'}"
    upload_dir: str = str(BASE_DIR / "data" / "uploads")
    max_upload_mb: int = 10
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    # Optional bearer token. When empty the app runs in trusted local mode.
    api_token: str = ""

    # --- Authentication ------------------------------------------------------
    # Set AUTH_ENABLED=true to turn on the account system (register/login/JWT).
    # While false the app stays in trusted-local mode for backwards compatibility.
    auth_enabled: bool = False
    # JWT_SECRET must be overridden before enabling accounts: the default value
    # is public (it ships in the source), so tokens signed with it can be
    # forged by anyone. Startup fails loudly in production when auth is on
    # with the default secret.
    jwt_secret: str = "change-me-local-dev-secret"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60
    refresh_token_days: int = 30
    # When true, demo accounts (candidate1..5) are created on first boot.
    seed_demo_accounts: bool = True
    demo_account_password: str = "RecruiMate@123"
    # Optional login verification notifications. SMS/email OTPs are only
    # available when their provider credentials are configured.
    auth_verify_email_enabled: bool = False
    auth_verify_sms_enabled: bool = False
    auth_otp_expiry_minutes: int = 10
    auth_otp_dev_mode: bool = False
    auth_email_from: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""

    # --- Interviewer voice (text-to-speech) ------------------------------------
    # auto    Pocket TTS if it is installed (pip install -r requirements-voice.txt), otherwise
    #         the computer's own voice through the browser
    # pocket  always try Pocket TTS (falls back to the computer's voice if it is missing)
    # browser always use the computer's own voice (no model download, no PyTorch)
    # off     the interviewer does not speak; answering by microphone still works
    tts_engine: str = "auto"

    # Default provider ("heuristic" works fully offline; configure a real one in Settings)
    default_provider: str = "heuristic"
    # Multi-agent routing: give each agent its own provider so no single model
    # (or free-tier quota) carries the whole pipeline. Format:
    #   "chatbot=groq,interview_agent=groq,resume_agent=gemini:gemini-3.5-flash-lite"
    # An agent whose provider has no key automatically uses the next configured
    # cloud provider instead of dropping to heuristics.
    agent_routes: str = (
        "chatbot=groq:openai/gpt-oss-20b,compatibility_agent=groq:openai/gpt-oss-20b,"
        "interview_agent=groq,gap_analysis_agent=groq,"
        "resume_agent=gemini,job_agent=gemini"
    )
    # Max successful LLM calls per user per UTC day (0 = unlimited). When the cap
    # is reached the gateway degrades gracefully to heuristic mode for the rest
    # of the day instead of erroring or draining a free-tier quota.
    ai_daily_request_limit: int = 200
    request_timeout: float = 60.0
    max_retries: int = 2
    # Never silently move to a paid model when a free one fails.
    allow_paid_fallback: bool = False

    # OpenRouter
    openrouter_api_key: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_model: str = "nvidia/nemotron-3-ultra-550b-a55b:free"

    # Groq
    groq_api_key: str = ""
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_model: str = "openai/gpt-oss-120b"

    # Gemini
    gemini_api_key: str = ""
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta"
    gemini_model: str = "gemini-3.5-flash-lite"

    # NVIDIA NIM (build.nvidia.com) — free endpoints, ~40 requests/minute.
    # NVIDIA may use free-tier inputs to improve its models: route only
    # non-personal work (job postings) here.
    nvidia_api_key: str = ""
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_model: str = "meta/llama-3.3-70b-instruct"

    # Cerebras — very fast OpenAI-compatible inference.
    cerebras_api_key: str = ""
    cerebras_base_url: str = "https://api.cerebras.ai/v1"
    cerebras_model: str = "gpt-oss-120b"

    # Per-agent API keys, so agents never share one account's quota, e.g.
    #   "compatibility_agent=<a second Gemini key from another Google Cloud project>"
    # The key is used with that agent's routed provider.
    agent_api_keys: str = ""

    # Self-hosted OpenCode server (session API, not OpenAI-compatible)
    opencode_base_url: str = "http://127.0.0.1:8080"
    opencode_username: str = "opencode"
    opencode_password: str = ""
    opencode_model: str = "opencode"

    # Ollama (OpenAI compatible)
    ollama_base_url: str = "http://127.0.0.1:11434/v1"
    ollama_model: str = "llama3.2"

    # Custom OpenAI-compatible providers may only target these hosts.
    allowed_custom_hosts: str = "localhost,127.0.0.1,::1"
    allow_private_hosts: bool = True

    # --- Jobs CLI integration (optional) -------------------------------------
    # github.com/thedavidweng/jobs-cli — an agent-native CLI that searches
    # Indeed, LinkedIn and a few public boards with stable JSON output.
    # RecruiMate only runs read-only commands (search/show/status); it never
    # applies to a job on the candidate's behalf.
    jobs_cli_enabled: bool = False
    jobs_cli_linkedin_authenticated: bool = False
    # Absolute path or a name on PATH. Empty = look up "jobs-cli" on PATH.
    jobs_cli_bin: str = ""
    jobs_cli_timeout: float = 45.0
    # Default Indeed market (ISO country code). Indeed needs a market.
    jobs_cli_country: str = ""
    # Directory holding the CLI's own config/session. RecruiMate never reads
    # or returns its contents.
    jobs_cli_config_dir: str = ""
    # Per-user request budget and the short-lived search cache.
    jobs_cli_rate_limit_per_minute: int = 10
    jobs_cli_cache_ttl: int = 120

    # Embeddings: "auto" uses sentence-transformers when installed, else hashed TF-IDF.
    embeddings_backend: str = "auto"
    sentence_transformer_model: str = "sentence-transformers/all-MiniLM-L6-v2"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

if settings.auth_enabled and settings.jwt_secret == "change-me-local-dev-secret":
    message = (
        "AUTH_ENABLED=true with the default JWT_SECRET is not safe: that secret is "
        "public in the source, so access tokens for any account can be forged. "
        "Set JWT_SECRET to a long random value (e.g. `openssl rand -hex 32`)."
    )
    if settings.environment == "production":
        raise RuntimeError(message)
    import warnings as _warnings

    _warnings.warn(message, RuntimeWarning, stacklevel=2)
