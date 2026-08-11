from app.repositories import cache_repo


def test_cache_round_trip_and_provider_isolation():
    cache_repo.set("same text", {"provider": "deepseek"}, "apa", "deepseek")
    cache_repo.set("same text", {"provider": "openai"}, "apa", "openai")

    assert cache_repo.get("same text", "apa", "deepseek") == {"provider": "deepseek"}
    assert cache_repo.get("same text", "apa", "openai") == {"provider": "openai"}
    assert cache_repo.size() == 2


def test_expired_cache_entry_is_removed(monkeypatch):
    now = 100.0
    monkeypatch.setattr(cache_repo.time, "monotonic", lambda: now)
    monkeypatch.setenv("CACHE_TTL", "10")
    cache_repo.set("text", "value")

    now = 111.0

    assert cache_repo.get("text") is None
    assert cache_repo.size() == 0


def test_evict_expired_returns_number_removed(monkeypatch):
    clock = {"now": 1.0}
    monkeypatch.setattr(cache_repo.time, "monotonic", lambda: clock["now"])
    monkeypatch.setenv("CACHE_TTL", "5")
    cache_repo.set("first", 1)
    cache_repo.set("second", 2)
    clock["now"] = 7.0

    assert cache_repo.evict_expired() == 2
    assert cache_repo.size() == 0
