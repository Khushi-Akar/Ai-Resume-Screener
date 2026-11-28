import os
import sys
import uuid
import pytest

# Ensure backend directory is in sys.path
backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

# Set environment variables BEFORE importing app or any backend modules
os.environ["SECRET_KEY"] = "test-secret"
os.environ["OPENROUTER_API_KEY"] = "test-key"
os.environ["DATABASE_URL"] = "sqlite:///./test.db"

from models.database import Base, engine, create_tables, SessionLocal
import models.quiz_models

# Initialize tables
create_tables()


@pytest.fixture(scope="session", autouse=True)
def manage_test_database():
    """Ensure tables are created before tests and cleaned up after session."""
    create_tables()
    yield
    engine.dispose()
    if os.path.exists("./test.db"):
        try:
            os.remove("./test.db")
        except Exception:
            pass


@pytest.fixture
def db_session():
    """Provides a database session for tests."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client(monkeypatch):
    """
    TestClient fixture for FastAPI app in main.py with heavy parts
    (job seeding, scheduler) monkeypatched out.
    """
    import services.rag_service
    import services.scheduler_service
    import services.email_service

    monkeypatch.setattr(services.rag_service, "seed_job_postings_if_empty", lambda: None)
    monkeypatch.setattr(services.scheduler_service, "start_scheduler", lambda: None)
    monkeypatch.setattr(services.email_service, "send_welcome_email", lambda email: None)

    from fastapi.testclient import TestClient
    from limiter import limiter
    from main import app

    # Rate limits (e.g. 5/minute on register) would make tests flaky; disable them.
    limiter.enabled = False

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def auth_helper(client):
    """
    Helper fixture to register and log in a user and return the auth header.
    Can be called as a function: auth_helper(email="...", password="...")
    """
    def _register_and_login(email: str = None, password: str = "Password123") -> dict:
        if not email:
            email = f"user_{uuid.uuid4().hex[:8]}@example.com"
        client.post("/api/auth/register", json={"email": email, "password": password})
        login_res = client.post(
            "/api/auth/login",
            data={"username": email, "password": password}
        )
        token = login_res.json().get("access_token")
        return {"Authorization": f"Bearer {token}"}

    return _register_and_login


@pytest.fixture
def auth_headers(auth_helper):
    """
    Helper fixture that registers and logs in a user and returns the auth header.
    """
    return auth_helper()
