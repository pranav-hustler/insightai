"""Authentication, JWT revocation, profile, and access control tests."""

from fastapi.testclient import TestClient

from tests.conftest import register_and_login


def test_register_login_me_and_never_expose_password(client: TestClient) -> None:
    token, user = register_and_login(client, email="alice@example.com", full_name="Alice")
    assert user["email"] == "alice@example.com"
    assert "hashed_password" not in user
    assert "password" not in user

    me_resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "alice@example.com"
    assert "hashed_password" not in me_resp.json()

    login_resp = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["access_token"]


def test_duplicate_register_and_bad_login_rejected(client: TestClient) -> None:
    register_and_login(client, email="bob@example.com")
    dup = client.post(
        "/api/auth/register",
        json={"email": "bob@example.com", "full_name": "Bob", "password": "StrongPass123!"},
    )
    assert dup.status_code == 409

    bad = client.post(
        "/api/auth/login",
        json={"email": "bob@example.com", "password": "WrongPassword"},
    )
    assert bad.status_code == 401


def test_logout_revokes_token_and_profile_update(client: TestClient) -> None:
    token, _ = register_and_login(client, email="carol@example.com", full_name="Carol")
    headers = {"Authorization": f"Bearer {token}"}

    patch_resp = client.patch("/api/auth/me", headers=headers, json={"full_name": "Carol Updated"})
    assert patch_resp.status_code == 200
    assert patch_resp.json()["full_name"] == "Carol Updated"

    logout_resp = client.post("/api/auth/logout", headers=headers)
    assert logout_resp.status_code == 200

    # Subsequent call with revoked token must fail
    after = client.get("/api/auth/me", headers=headers)
    assert after.status_code == 401
