from unittest.mock import patch
from models.database import User, ResumeSession, InterviewQuestion


def test_resume_and_interview_session_ownership(client, auth_helper, db_session):
    # 1. Create User A and User B via auth
    email_a = "user_a@example.com"
    email_b = "user_b@example.com"
    headers_a = auth_helper(email=email_a, password="Password123")
    headers_b = auth_helper(email=email_b, password="Password123")

    # Fetch User A's ID from database
    user_a = db_session.query(User).filter(User.email == email_a).first()
    assert user_a is not None

    # 2. User A creates a ResumeSession directly in the DB
    session_a = ResumeSession(
        user_id=user_a.id,
        resume_text="Senior Python Developer with 5 years experience in FastAPI and Docker.",
        job_description="Seeking a Senior Python Developer with backend API experience.",
        job_title="Senior Python Developer",
        fit_score=88.5,
        matched_skills='["Python", "FastAPI"]',
        missing_skills='["Kubernetes"]',
        summary="Strong candidate matching requirements.",
        mistakes='[]',
        recommendations='["Add cloud experience"]',
        ats_score=90
    )
    db_session.add(session_a)
    db_session.commit()
    db_session.refresh(session_a)
    session_id = session_a.id

    # Add an interview question for this session so question endpoints return data
    question_a = InterviewQuestion(
        session_id=session_id,
        question_text="How does FastAPI handle asynchronous requests?",
        category="technical",
        difficulty="medium",
        answer_score=9.0,
        user_answer="FastAPI uses asyncio event loop under the hood.",
        ai_feedback="Great technical depth."
    )
    db_session.add(question_a)
    db_session.commit()

    # 3. Test GET /api/resume/session/{session_id}
    # User B gets 404
    res_b_resume = client.get(f"/api/resume/session/{session_id}", headers=headers_b)
    assert res_b_resume.status_code == 404
    assert res_b_resume.json()["detail"] == "Session not found"

    # User A gets 200
    res_a_resume = client.get(f"/api/resume/session/{session_id}", headers=headers_a)
    assert res_a_resume.status_code == 200
    assert res_a_resume.json()["id"] == session_id

    # 4. Test every /api/interview endpoint for that session:
    # 4a. POST /api/interview/prepare/{session_id}
    with patch("routers.interview.store_resume_in_vector_db", return_value=3):
        res_b_prepare = client.post(f"/api/interview/prepare/{session_id}", headers=headers_b)
        assert res_b_prepare.status_code == 404
        assert res_b_prepare.json()["detail"] == "Session not found"

        res_a_prepare = client.post(f"/api/interview/prepare/{session_id}", headers=headers_a)
        assert res_a_prepare.status_code == 200
        assert res_a_prepare.json()["ready"] is True

    # 4b. GET /api/interview/questions/{session_id}
    res_b_questions = client.get(f"/api/interview/questions/{session_id}", headers=headers_b)
    assert res_b_questions.status_code == 404
    assert res_b_questions.json()["detail"] == "Session not found"

    res_a_questions = client.get(f"/api/interview/questions/{session_id}", headers=headers_a)
    assert res_a_questions.status_code == 200
    assert len(res_a_questions.json()) >= 1

    # 4c. GET /api/interview/session-summary/{session_id}
    res_b_summary = client.get(f"/api/interview/session-summary/{session_id}", headers=headers_b)
    assert res_b_summary.status_code == 404
    assert res_b_summary.json()["detail"] == "Session not found"

    res_a_summary = client.get(f"/api/interview/session-summary/{session_id}", headers=headers_a)
    assert res_a_summary.status_code == 200
    assert "average_score" in res_a_summary.json()

    # 4d. GET /api/interview/percentile/{session_id}
    res_b_percentile = client.get(f"/api/interview/percentile/{session_id}", headers=headers_b)
    assert res_b_percentile.status_code == 404
    assert res_b_percentile.json()["detail"] == "Session not found"

    res_a_percentile = client.get(f"/api/interview/percentile/{session_id}", headers=headers_a)
    assert res_a_percentile.status_code == 200
    assert "percentile" in res_a_percentile.json()
