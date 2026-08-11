import os
from pathlib import Path

# Load .env at project root for local dev (docker-compose injects vars directly).
_HERE = Path(__file__).resolve().parent
for _d in (_HERE, _HERE.parent, _HERE.parent.parent):
    _ef = _d / ".env"
    if _ef.is_file():
        with open(_ef, encoding="utf-8") as _f:
            for _line in _f:
                _line = _line.strip()
                if _line and not _line.startswith("#") and "=" in _line:
                    _k, _, _v = _line.partition("=")
                    os.environ.setdefault(_k.strip(), _v.strip())
        break


def _env(key: str, default: str = "") -> str:
    return os.environ.get(key, default)


class _Settings:
    # LLM
    @property
    def deepseek_api_key(self):        return _env("DEEPSEEK_API_KEY")
    @property
    def llm_base_url(self):            return _env("LLM_BASE_URL", "https://api.deepseek.com")
    @property
    def llm_model(self):               return _env("LLM_MODEL", "deepseek-chat")
    @property
    def openai_api_key(self):          return _env("OPENAI_API_KEY")
    @property
    def openai_base_url(self):         return _env("OPENAI_BASE_URL", "https://api.openai.com/v1")
    @property
    def openai_model(self):            return _env("OPENAI_MODEL", "gpt-4o-mini")
    @property
    def llm_max_tokens_claims(self):   return int(_env("LLM_MAX_TOKENS_CLAIMS", "8192"))
    @property
    def llm_max_tokens_similarity(self): return int(_env("LLM_MAX_TOKENS_SIMILARITY", "256"))

    # Database
    @property
    def db_path(self):                 return _env("DB_PATH", "sessions.db")

    # Logging
    @property
    def log_dir(self):                 return _env("LOG_DIR", "logs")
    @property
    def log_max_bytes(self):           return int(_env("LOG_MAX_BYTES", str(5 * 1024 * 1024)))
    @property
    def log_backup_count(self):        return int(_env("LOG_BACKUP_COUNT", "5"))

    # Cache
    @property
    def cache_ttl(self):               return int(_env("CACHE_TTL", "3600"))

    # API limits
    @property
    def max_text_chars(self):          return int(_env("MAX_TEXT_CHARS", "300000"))

    # External APIs
    @property
    def crossref_base_url(self):       return _env("CROSSREF_BASE_URL", "https://api.crossref.org/works")
    @property
    def crossref_user_agent(self):     return _env("CROSSREF_USER_AGENT", "AI-VerificationAssistant/1.0 (mailto:admin@example.com)")
    @property
    def crossref_timeout(self):        return float(_env("CROSSREF_TIMEOUT", "8.0"))
    @property
    def semantic_scholar_base_url(self): return _env("SEMANTIC_SCHOLAR_BASE_URL", "https://api.semanticscholar.org/graph/v1/paper/search")
    @property
    def semantic_scholar_timeout(self): return float(_env("SEMANTIC_SCHOLAR_TIMEOUT", "8.0"))

    # Email
    @property
    def smtpserver(self):              return _env("SMTPSERVER", "smtp.gmail.com")
    @property
    def smtpport(self):                return int(_env("SMTPPORT", "465"))
    @property
    def smtpemail(self):               return _env("SMTPEMAIL", "mycomp9900project@gmail.com")
    @property
    def smtppassword(self):            return _env("SMTPPASSWORD", "")

    # JWT
    @property
    def secretkey(self):               return _env("SECRETKEY", "7b2c8a9f0e1d5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b")
    @property
    def algorithm(self):               return _env("ALGORITHM", "HS256")
    @property
    def accesstokenexpireminutes(self): return int(_env("ACCESSTOKENEXPIREMINUTES", "10"))


settings = _Settings()
