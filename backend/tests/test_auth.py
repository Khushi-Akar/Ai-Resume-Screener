def test_register_succeeds(client):
    email = "register_success@example.com"
    password = "Password123"
    response = client.post("/api/auth/register", json={"email": email, "password": password})
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == email
    assert "id" in data


def test_register_duplicate_email_rejected(client):
    email = "duplicate_test@example.com"
    password = "Password123"
    first = client.post("/api/auth/register", json={"email": email, "password": password})
    assert first.status_code == 200

    second = client.post("/api/auth/register", json={"email": email, "password": password})
    assert second.status_code == 400
    assert "already registered" in second.json()["detail"].lower()


def test_register_weak_password_rejected(client):
    # Too short (<8 chars)
    res_short = client.post(
        "/api/auth/register",
        json={"email": "weak1@example.com", "password": "Pass1"}
    )
    assert res_short.status_code == 400

    # No numbers
    res_no_digits = client.post(
        "/api/auth/register",
        json={"email": "weak2@example.com", "password": "PasswordOnly"}
    )
    assert res_no_digits.status_code == 400

    # No letters
    res_no_letters = client.post(
        "/api/auth/register",
        json={"email": "weak3@example.com", "password": "123456789"}
    )
    assert res_no_letters.status_code == 400


def test_login_works(client):
    email = "login_success@example.com"
    password = "Password123"
    reg = client.post("/api/auth/register", json={"email": email, "password": password})
    assert reg.status_code == 200

    login_res = client.post(
        "/api/auth/login",
        data={"username": email, "password": password}
    )
    assert login_res.status_code == 200
    token_data = login_res.json()
    assert "access_token" in token_data
    assert token_data.get("token_type") == "bearer"


def test_login_wrong_password_gives_401(client):
    email = "wrong_pass_user@example.com"
    password = "Password123"
    reg = client.post("/api/auth/register", json={"email": email, "password": password})
    assert reg.status_code == 200

    login_res = client.post(
        "/api/auth/login",
        data={"username": email, "password": "IncorrectPassword999"}
    )
    assert login_res.status_code == 401
    assert "incorrect" in login_res.json()["detail"].lower()


def test_me_needs_token(client, auth_headers):
    # Without token
    no_auth = client.get("/api/auth/me")
    assert no_auth.status_code == 401

    # With invalid token
    bad_auth = client.get("/api/auth/me", headers={"Authorization": "Bearer invalidtoken123"})
    assert bad_auth.status_code == 401

    # With valid token
    valid_auth = client.get("/api/auth/me", headers=auth_headers)
    assert valid_auth.status_code == 200
    assert "email" in valid_auth.json()
