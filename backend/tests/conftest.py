import pytest
from fastapi.testclient import TestClient

from app.database import init_db
from app.main import app
from app.repositories import cache_repo
from app.routers import auth


@pytest.fixture(autouse=True)
def isolated_state(tmp_path, monkeypatch):
    """Give every test an empty database, cache, and CAPTCHA store."""
    monkeypatch.setenv("DB_PATH", str(tmp_path / "test.db"))
    init_db()
    cache_repo._store.clear()
    auth.captcha_store.clear()
    yield
    cache_repo._store.clear()
    auth.captcha_store.clear()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client
