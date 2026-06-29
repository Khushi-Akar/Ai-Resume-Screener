from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import json
from models.database import get_db, ResumeSession, InterviewQuestion
from models.schemas import QuestionResponse, AnswerSubmission, FeedbackResponse
from services.rag_service import store_resume_in_vector_db, retrieve_relevant_context
from services.llm_service import evaluate_answer, generate_conversational_next_question
router = APIRouter(prefix="/api/interview", tags=["interview"])
@router.post("/prepare/{session_id}")
async def prepare_interview(session_id: int, db: Session = Depends(get_db)):
    """
    Store the session's resume + JD in ChromaDB for RAG.
    Call this once before starting the interview.
    """
    session = db.query(ResumeSession).filter(
        ResumeSession.id == session_id
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    count = store_resume_in_vector_db(
        session_id,
        session.resume_text,
        session.job_description
    )
    return {"message": f"Stored {count} chunks in vector database", "ready": True}
@router.get("/questions/{session_id}", response_model=List[QuestionResponse])
async def get_questions(session_id: int, db: Session = Depends(get_db)):
    """Get all interview questions for a session"""
    questions = db.query(InterviewQuestion).filter(
        InterviewQuestion.session_id == session_id
    ).all()
    if not questions:
        raise HTTPException(
            status_code=404,
            detail="No questions found. Upload a resume first."
        )
    return questions
@router.post("/submit-answer", response_model=FeedbackResponse)
async def submit_answer(
    submission: AnswerSubmission,
    db: Session = Depends(get_db)
):
    """
    Submit a spoken answer transcript for AI evaluation.
    Evaluates the current response, decides if more signals are needed,
    and returns score, feedback, and the dynamically generated next question (if any).
    """
    # Get the question from DB
    question = db.query(InterviewQuestion).filter(
        InterviewQuestion.id == submission.question_id
    ).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    # Get relevant context from ChromaDB using RAG
    context = retrieve_relevant_context(
        question.session_id,
        question.question_text,
        n_results=3
    )
    # Call LLM to evaluate the answer
    feedback_data = evaluate_answer(
        question=question.question_text,
        answer=submission.answer_transcript,
        job_context=context
    )
    # Save the answer and feedback to DB
    question.user_answer = submission.answer_transcript
    question.ai_feedback = feedback_data["feedback"]
    question.answer_score = feedback_data["answer_score"]
    question.strengths = json.dumps(feedback_data.get("strengths", []))
    question.improvements = json.dumps(feedback_data.get("improvements", []))
    db.commit()

    # Get the session details
    session = db.query(ResumeSession).filter(ResumeSession.id == question.session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    # Fetch all answered questions so far to build interview history
    answered_questions = db.query(InterviewQuestion).filter(
        InterviewQuestion.session_id == question.session_id,
        InterviewQuestion.user_answer.isnot(None)
    ).order_by(InterviewQuestion.id.asc()).all()

    history = [
        {
            "question": q.question_text,
            "answer": q.user_answer,
            "score": q.answer_score
        }
        for q in answered_questions
    ]

    # Generate the next logical question or end the session
    next_step = generate_conversational_next_question(
        resume_text=session.resume_text,
        job_description=session.job_description,
        history=history,
        max_questions=5  # asks 5 questions
    )

    if next_step["done"] or not next_step["next_question"]:
        return FeedbackResponse(
            question_id=question.id,
            answer_score=feedback_data["answer_score"],
            feedback=feedback_data["feedback"],
            strengths=feedback_data["strengths"],
            improvements=feedback_data["improvements"],
            interview_done=True,
            next_question=None
        )

    # Save the dynamically generated next question to DB
    nq_data = next_step["next_question"]
    next_question_obj = InterviewQuestion(
        session_id=question.session_id,
        question_text=nq_data["question_text"],
        category=nq_data["category"],
        difficulty=nq_data["difficulty"]
    )
    db.add(next_question_obj)
    db.commit()
    db.refresh(next_question_obj)

    next_question_response = QuestionResponse(
        id=next_question_obj.id,
        question_text=next_question_obj.question_text,
        category=next_question_obj.category,
        difficulty=next_question_obj.difficulty
    )

    return FeedbackResponse(
        question_id=question.id,
        answer_score=feedback_data["answer_score"],
        feedback=feedback_data["feedback"],
        strengths=feedback_data["strengths"],
        improvements=feedback_data["improvements"],
        interview_done=False,
        next_question=next_question_response
    )
@router.get("/session-summary/{session_id}")
async def get_session_summary(session_id: int, db: Session = Depends(get_db)):
    """Get overall interview performance for a session"""
    questions = db.query(InterviewQuestion).filter(
        InterviewQuestion.session_id == session_id,
        InterviewQuestion.answer_score.isnot(None)
    ).all()
    if not questions:
        return {
            "total_questions": 0,
            "answered": 0,
            "average_score": 0.0,
            "strengths": [],
            "improvements": [],
            "missing_skills": [],
            "questions": []
        }
    
    session = db.query(ResumeSession).filter(ResumeSession.id == session_id).first()
    missing_skills = json.loads(session.missing_skills or '[]') if session else []

    all_strengths = []
    all_improvements = []
    
    for q in questions:
        all_strengths.extend(json.loads(q.strengths or '[]'))
        all_improvements.extend(json.loads(q.improvements or '[]'))

    scores = [q.answer_score for q in questions]
    avg_score = sum(scores) / len(scores)
    return {
        "total_questions": len(questions),
        "answered": len([q for q in questions if q.user_answer]),
        "average_score": round(avg_score, 1),
        "strengths": list(set(all_strengths)),
        "improvements": list(set(all_improvements)),
        "missing_skills": missing_skills,
        "questions": [
            {
                "id": q.id,
                "question": q.question_text,
                "category": q.category,
                "difficulty": q.difficulty or "medium",
                "score": q.answer_score,
                "feedback": q.ai_feedback
            }
            for q in questions
        ]
    }