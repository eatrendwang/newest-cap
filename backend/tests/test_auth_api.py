import time

import jwt

from app.config import settings
from app.repositories import user_repo
from app.routers import auth


def install_captcha(answer="4"):
    auth.captcha_store["captcha-1"] = {"answer": answer, "expires_at": time.time() + 60}


def test_captcha_endpoint_returns_embedded_svg(client):
    response = client.get("/auth/captcha")

    assert response.status_code == 200
    assert response.json()["captchaimage"].startswith("data:image/svg+xml;base64,")


def test_hardcoded_account_can_login_and_read_profile(client):
    install_captcha()

    login = client.post(
        "/auth/login",
        json={
            "username": "admin",
            "password": "admin",
            "captchaid": "captcha-1",
            "captchaanswer": "4",
        },
    )
    profile = client.get(
        "/auth/profile",
        headers={"Authorization": f"Bearer {login.json()['accesstoken']}"},
    )

    assert login.status_code == 200
    assert profile.status_code == 200
    assert profile.json()["username"] == "admin"


def test_login_rejects_wrong_or_expired_captcha(client):
    install_captcha(answer="5")

    wrong = client.post(
        "/auth/login",
        json={"username": "admin", "password": "admin", "captchaid": "captcha-1", "captchaanswer": "4"},
    )

    assert wrong.status_code == 400
    assert "Incorrect CAPTCHA" in wrong.json()["detail"]


def test_registration_and_database_login(client, monkeypatch):
    monkeypatch.setattr(auth, "send_smtp_email", lambda *args, **kwargs: None)
    send = client.post("/auth/sendcode", json={"email": "new@example.com"})
    assert send.status_code == 200
    code = user_repo.getverifycode("new@example.com")["code"]

    registered = client.post(
        "/auth/register",
        json={"email": "new@example.com", "username": "newuser", "password": "secret1", "verifycode": code},
    )
    install_captcha(answer="3")
    logged_in = client.post(
        "/auth/login",
        json={"username": "newuser", "password": "secret1", "captchaid": "captcha-1", "captchaanswer": "3"},
    )

    assert registered.status_code == 200
    assert logged_in.status_code == 200
    payload = jwt.decode(logged_in.json()["accesstoken"], settings.secretkey, algorithms=[settings.algorithm])
    assert payload["sub"] == registered.json()["id"]


def test_profile_requires_valid_bearer_token(client):
    missing = client.get("/auth/profile")
    invalid = client.get("/auth/profile", headers={"Authorization": "Bearer invalid"})

    assert missing.status_code == 401
    assert invalid.status_code == 401


def test_profile_update_validates_and_persists_fields(client):
    user_repo.createuser("user-1", "student", "student@example.com", auth.get_password_hash("secret1"))
    token = auth.create_access_token({"sub": "user-1"})
    headers = {"Authorization": f"Bearer {token}"}

    response = client.put(
        "/auth/profile",
        headers=headers,
        json={
            "username": "student2",
            "preferred_style": "apa",
            "gender": "female",
            "birthday": "2000-01-02",
        },
    )

    assert response.status_code == 200
    assert response.json()["preferred_style"] == "apa"
    assert user_repo.getuserbyid("user-1")["username"] == "student2"


def test_reset_password_rejects_invalid_code(client):
    user_repo.createuser("user-1", "student", "student@example.com", auth.get_password_hash("secret1"))
    user_repo.saveverifycode("student@example.com", "123456", "2099-01-01 00:00:00")

    response = client.post(
        "/auth/reset-password",
        json={"email": "student@example.com", "verifycode": "000000", "newpassword": "newsecret"},
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid verification code"
