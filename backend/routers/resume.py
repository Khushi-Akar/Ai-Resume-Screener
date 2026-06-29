from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException
from sqlalchemy.orm import Session
import json

from routers.auth import get_current_user
from models.database import (
    get_db,
    ResumeSession,
    InterviewQuestion
)

from models.schemas import ScoreResponse, SessionHistoryItem

from services.pdf_parser import (
    extract_text_from_pdf,
    validate_pdf
)

from services.llm_service import (
    score_resume,
    generate_interview_questions
)

router = APIRouter(
    prefix="/api/resume",
    tags=["resume"]
)


@router.post(
    "/upload-and-score",
    response_model=ScoreResponse
)
def upload_and_score(
    resume: UploadFile = File(...),
    job_description: str = Form(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Upload resume PDF and job description.
    Extract resume text.
    Score resume using LLM.
    Generate interview questions.
    Save everything to database.
    """

    # Read uploaded file
    file_bytes = resume.file.read()

    # Validate PDF
    if not validate_pdf(file_bytes):
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF file"
        )

    # Extract text
    resume_text = extract_text_from_pdf(file_bytes)

    if len(resume_text.strip()) < 100:
        raise HTTPException(
            status_code=400,
            detail="Could not extract enough text from PDF"
        )

    # Score resume
    try:
        score_data = score_resume(
            resume_text,
            job_description
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Resume scoring failed: {str(e)}"
        )

    # Calculate skill changes compared to the previous user session
    previous_session = db.query(ResumeSession).filter(
        ResumeSession.user_id == current_user.id
    ).order_by(ResumeSession.created_at.desc()).first()

    current_matched = score_data.get("matched_skills", [])
    current_missing = score_data.get("missing_skills", [])
    improved_skills = []
    down_skills = []

    if previous_session:
        prev_matched = json.loads(previous_session.matched_skills or '[]')
        prev_missing = json.loads(previous_session.missing_skills or '[]')

        improved_skills = [skill for skill in current_matched if skill not in prev_matched]
        down_skills = [skill for skill in prev_matched if skill not in current_matched]


    # Save session
    session = ResumeSession(
        user_id=current_user.id,
        resume_text=resume_text,
        job_description=job_description,
        fit_score=score_data.get("fit_score", 0),
        matched_skills=json.dumps(current_matched),
        missing_skills=json.dumps(current_missing),
        summary=score_data.get("summary", ""),
        mistakes=json.dumps(score_data.get("mistakes", [])),
        recommendations=json.dumps(score_data.get("recommendations", []))
    )

    db.add(session)
    db.commit()
    db.refresh(session)

    # Generate interview questions
    try:
        questions_data = generate_interview_questions(
            resume_text,
            job_description,
            num_questions=1
        )

        print("\n===== GENERATED QUESTIONS =====")
        print(questions_data)
        print("===============================\n")

        if isinstance(questions_data, list):

            for q in questions_data:

                question_text = str(
                    q.get("question_text", "")
                ).strip()

                if not question_text:
                    print("Skipping empty question:", q)
                    continue

                question = InterviewQuestion(
                    session_id=session.id,
                    question_text=question_text,
                    category=q.get(
                        "category",
                        "technical"
                    ),
                    difficulty=q.get(
                        "difficulty",
                        "easy"
                    )
                )

                db.add(question)

            db.commit()

    except Exception as e:
        print("Question generation error:", e)

    # Return response
    return ScoreResponse(
        session_id=session.id,
        fit_score=score_data.get("fit_score", 0),
        matched_skills=current_matched,
        missing_skills=current_missing,
        summary=score_data.get("summary", ""),
        recommendations=score_data.get("recommendations", []),
        improved_skills=improved_skills,
        down_skills=down_skills,
        mistakes=score_data.get("mistakes", []),
        created_at=session.created_at
    )


@router.get("/session/{session_id}")
def get_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get saved analysis session
    """

    session = (
        db.query(ResumeSession)
        .filter(ResumeSession.id == session_id)
        .first()
    )

    if not session or session.user_id != current_user.id:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    created_at = session.created_at
    previous_session = db.query(ResumeSession).filter(
        ResumeSession.user_id == current_user.id,
        ResumeSession.id != session.id
    ).order_by(ResumeSession.created_at.desc()).first()

    current_matched = json.loads(session.matched_skills or '[]')
    current_missing = json.loads(session.missing_skills or '[]')
    improved_skills = []
    down_skills = []

    if previous_session:
        prev_matched = json.loads(previous_session.matched_skills or '[]')
        prev_missing = json.loads(previous_session.missing_skills or '[]')

        improved_skills = [skill for skill in current_matched if skill not in prev_matched]
        down_skills = [skill for skill in prev_matched if skill not in current_matched]


    return {
        "id": session.id,
        "fit_score": session.fit_score,
        "matched_skills": current_matched,
        "missing_skills": current_missing,
        "summary": session.summary,
        "created_at": created_at,
        "improved_skills": improved_skills,
        "down_skills": down_skills,
        "mistakes": json.loads(session.mistakes or '[]'),
        "recommendations": json.loads(session.recommendations or '[]')
    }


@router.get("/sessions", response_model=list[SessionHistoryItem])
def get_session_history(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    sessions = (
        db.query(ResumeSession)
        .filter(ResumeSession.user_id == current_user.id)
        .order_by(ResumeSession.created_at.desc())
        .limit(8)
        .all()
    )

    return [
        {
            "session_id": s.id,
            "fit_score": s.fit_score,
            "matched_skills": json.loads(s.matched_skills or '[]'),
            "missing_skills": json.loads(s.missing_skills or '[]'),
            "summary": s.summary,
            "created_at": s.created_at,
        }
        for s in sessions
    ]
