import hashlib
import time
from typing import Any
from app.config import settings

_store: dict[str, tuple[Any, float]] = {}  # key → (value, expires_at)


def _cache_key(text: str, citation_style: str = "auto", llm_provider: str = "deepseek") -> str:
    payload = f"{llm_provider}:{citation_style}:{text}"
    return hashlib.sha256(payload.encode()).hexdigest()


def get(text: str, citation_style: str = "auto", llm_provider: str = "deepseek") -> Any | None:
    key = _cache_key(text, citation_style, llm_provider)
    entry = _store.get(key)
    if entry is None:
        return None
    value, expires_at = entry
    if time.monotonic() > expires_at:
        del _store[key]
        return None
    return value


def set(text: str, value: Any, citation_style: str = "auto", llm_provider: str = "deepseek") -> None:
    key = _cache_key(text, citation_style, llm_provider)
    _store[key] = (value, time.monotonic() + settings.cache_ttl)


def size() -> int:
    return len(_store)


def evict_expired() -> int:
    now = time.monotonic()
    expired = [k for k, (_, exp) in _store.items() if now > exp]
    for k in expired:
        del _store[k]
    return len(expired)
