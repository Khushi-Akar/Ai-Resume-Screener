from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List
import json
import asyncio
from models.database import get_db, ResumeSession, InterviewQuestion
from models.schemas import QuestionResponse, AnswerSubmission, FeedbackResponse
from services.rag_service import store_resume_in_vector_db, retrieve_relevant_context
from services.llm_service import evaluate_answer, generate_conversational_next_question, handle_llm_exception
from routers.auth import get_current_user
router = APIRouter(prefix="/api/interview", tags=["interview"])
@router.post("/prepare/{session_id}")
async def prepare_interview(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Store the session's resume + JD in ChromaDB for RAG.
    Call this once before starting the interview.
    """
    session = db.query(ResumeSession).filter(
        ResumeSession.id == session_id
    ).first()
    if not session or session.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    count = store_resume_in_vector_db(
        session_id,
        session.resume_text,
        session.job_description
    )
    return {"message": f"Stored {count} chunks in vector database", "ready": True}
@router.get("/questions/{session_id}", response_model=List[QuestionResponse])
async def get_questions(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Get all interview questions for a session"""
    session = db.query(ResumeSession).filter(
        ResumeSession.id == session_id
    ).first()
    if not session or session.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Session not found")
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
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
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
    session = db.query(ResumeSession).filter(
        ResumeSession.id == question.session_id
    ).first()
    if not session or session.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Question not found")
    # Get relevant context from ChromaDB using RAG
    context = retrieve_relevant_context(
        question.session_id,
        question.question_text,
        n_results=3
    )
    # Call LLM to evaluate the answer
    try:
        feedback_data = await asyncio.to_thread(
            evaluate_answer,
            question=question.question_text,
            answer=submission.answer_transcript,
            job_context=context
        )
    except Exception as e:
        handle_llm_exception(e)
    # Save the answer and feedback to DB
    question.user_answer = submission.answer_transcript
    question.ai_feedback = feedback_data["feedback"]
    question.answer_score = feedback_data["answer_score"]
    question.strengths = json.dumps(feedback_data.get("strengths", []))
    question.improvements = json.dumps(feedback_data.get("improvements", []))
    db.commit()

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
    try:
        next_step = await asyncio.to_thread(
            generate_conversational_next_question,
            resume_text=session.resume_text,
            job_description=session.job_description,
            history=history,
            max_questions=5  # asks 5 questions
        )
    except Exception as e:
        handle_llm_exception(e)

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
async def get_session_summary(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Get overall interview performance for a session"""
    session = db.query(ResumeSession).filter(
        ResumeSession.id == session_id
    ).first()
    if not session or session.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Session not found")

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


@router.get("/percentile/{session_id}")
def get_interview_percentile(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Compute interview percentile rank of this session's overall score against all other sessions.
    """
    session = db.query(ResumeSession).filter(
        ResumeSession.id == session_id
    ).first()
    if not session or session.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Session not found")
    # 1. Get target average score (standard or conversational turns)
    target_q_scores = db.query(InterviewQuestion.answer_score).filter(
        InterviewQuestion.session_id == session_id,
        InterviewQuestion.answer_score.isnot(None)
    ).all()
    
    is_conversational = False
    if target_q_scores:
        target_avg = sum(s[0] for s in target_q_scores) / len(target_q_scores)
    else:
        # Check ConversationTurn from conversational_router
        try:
            from routers.conversational_router import ConversationTurn
            target_t_scores = db.query(ConversationTurn.answer_score).filter(
                ConversationTurn.session_id == session_id,
                ConversationTurn.role == "candidate",
                ConversationTurn.answer_score.isnot(None)
            ).all()
            if not target_t_scores:
                return {
                    "percentile": 100.0,
                    "total_compared": 0,
                    "comparison_sentence": "No comparative interview scores found yet."
                }
            target_avg = sum(s[0] for s in target_t_scores) / len(target_t_scores)
            is_conversational = True
        except ImportError:
            return {
                "percentile": 100.0,
                "total_compared": 0,
                "comparison_sentence": "No comparative interview scores found yet."
            }
            
    # 2. Get averages of other sessions
    other_averages = []
    if not is_conversational:
        other_sessions = db.query(
            InterviewQuestion.session_id,
            func.avg(InterviewQuestion.answer_score)
        ).filter(
            InterviewQuestion.session_id != session_id,
            InterviewQuestion.answer_score.isnot(None)
        ).group_by(InterviewQuestion.session_id).all()
        other_averages = [row[1] for row in other_sessions]
    else:
        try:
            from routers.conversational_router import ConversationTurn
            other_sessions = db.query(
                ConversationTurn.session_id,
                func.avg(ConversationTurn.answer_score)
            ).filter(
                ConversationTurn.session_id != session_id,
                ConversationTurn.role == "candidate",
                ConversationTurn.answer_score.isnot(None)
            ).group_by(ConversationTurn.session_id).all()
            other_averages = [row[1] for row in other_sessions]
        except Exception:
            pass
            
    total_compared = len(other_averages)
    if total_compared == 0:
        percentile = 100.0
    else:
        count_lower_or_equal = sum(1 for s in other_averages if s <= target_avg)
        percentile = (count_lower_or_equal / total_compared) * 100.0
        
    percentile = round(percentile, 1)
    
    return {
        "percentile": percentile,
        "total_compared": total_compared,
        "comparison_sentence": f"Your answers scored higher than {percentile}% of candidates."
    }

