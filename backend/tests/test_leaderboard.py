from models.database import User
from models.quiz_models import QuizQuestion, QuizAttempt
from routers.quiz import _mask_email


def test_leaderboard_emails_are_masked(client, db_session):
    # 1. Create a user with a known email
    test_email = "janedoe.developer@techcompany.com"
    user = User(
        email=test_email,
        hashed_password="pbkdf2_sha256$test$hashedpassword"
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    # 2. Create a quiz question
    question = QuizQuestion(
        category="dsa",
        difficulty="easy",
        question_text="What is the time complexity of binary search?",
        correct_answer="O(log n)",
        topic="searching"
    )
    db_session.add(question)
    db_session.commit()
    db_session.refresh(question)

    # 3. Create a correct quiz attempt so the user appears on the leaderboard
    attempt = QuizAttempt(
        user_id=user.id,
        question_id=question.id,
        user_answer="O(log n)",
        is_correct=True,
        time_taken_seconds=15
    )
    db_session.add(attempt)
    db_session.commit()

    # 4. Request the leaderboard endpoint
    response = client.get("/api/quiz/leaderboard")
    assert response.status_code == 200
    leaderboard = response.json()
    assert len(leaderboard) >= 1

    # 5. Verify that raw email is NEVER exposed and masked format is returned
    returned_emails = [item["email"] for item in leaderboard]
    assert test_email not in returned_emails

    # Check that the masked version exists and follows the expected pattern
    expected_masked = _mask_email(test_email)
    assert expected_masked in returned_emails
    assert "ja***@techcompany.com" in returned_emails

    for email in returned_emails:
        assert "***" in email


def test_mask_email_function_unit():
    assert _mask_email("john.doe@example.com") == "jo***@example.com"
    assert _mask_email("ab@example.com") == "a***@example.com"
    assert _mask_email("a@example.com") == "a***@example.com"
    assert _mask_email("") == ""
    assert _mask_email("invalid-email") == "invalid-email"
