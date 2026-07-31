from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func, text, Integer, cast, Date
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime, date, timedelta
import json
import asyncio

from models.database import get_db, User, ResumeSession
from models.quiz_models import QuizQuestion, QuizAttempt
from models.schemas import QuizSubmitRequest, QuizSubmitAnswerRequest
from routers.auth import get_current_user
from services.quiz_generator import generate_quiz_questions, evaluate_dsa_code_with_llm, _is_low_quality_question
from services.llm_service import handle_llm_exception
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.sql.expression import Cast

@compiles(Cast, 'sqlite')
def compile_cast_sqlite(element, compiler, **kw):
    if isinstance(element.type, Date):
        return f"date({compiler.process(element.clause, **kw)})"
    return compiler.visit_cast(element, **kw)

import logging
logger = logging.getLogger("quiz_router")

router = APIRouter(prefix="/api/quiz", tags=["quiz"])

# =========================
# Pydantic Schemas
# =========================
class QuizQuestionClientResponse(BaseModel):
    id: int
    category: str
    difficulty: str
    question_text: str
    options: Optional[List[str]] = None
    topic: str
    question_type: Optional[str] = None
    time_limit: Optional[int] = None

class RoleQuizResponse(BaseModel):
    detected_role: str
    questions: List[QuizQuestionClientResponse]

class QuizSubmitResponse(BaseModel):
    is_correct: bool
    correct_answer: str
    explanation: str

class QuizSubmitAnswerResponse(BaseModel):
    is_correct: bool
    correct_answer: str
    explanation: str
    score_delta: int

class AttemptedQuestionDetail(BaseModel):
    question_id: int
    question_text: str
    category: str
    difficulty: str
    user_answer: str
    correct_answer: str
    is_correct: bool
    explanation: str
    time_taken_seconds: int

class SessionResultsResponse(BaseModel):
    results: List[AttemptedQuestionDetail]
    category_breakdown: dict

class LeaderboardItem(BaseModel):
    rank: int
    email: str
    correct_count: int
    avg_time: float

class UserStatsResponse(BaseModel):
    accuracy: float
    streak: int
    category_breakdown: dict

# =========================
# Endpoints
# =========================

@router.get("/generate", response_model=List[QuizQuestionClientResponse])
async def generate_quiz(
    category: str,
    difficulty: str,
    count: int = 5,
    db: Session = Depends(get_db)
):
    """Generates fresh questions, saves them to DB, and returns them to client without answers"""
    if category not in ['dsa', 'reasoning']:
        raise HTTPException(status_code=400, detail="Invalid category. Use 'dsa' or 'reasoning'.")
    if difficulty not in ['easy', 'medium', 'hard']:
        raise HTTPException(status_code=400, detail="Invalid difficulty. Use 'easy', 'medium', 'hard'.")

    try:
        selected_questions, _ = await generate_quiz_questions("", "", count=count, category=category, difficulty=difficulty)
    except Exception as e:
        handle_llm_exception(e)
    
    questions_to_return = []
    
    for q_data in selected_questions:
        options_json = json.dumps(q_data.get("options")) if q_data.get("options") else None
        
        db_question = QuizQuestion(
            category=category,
            difficulty=q_data.get("difficulty", difficulty),
            question_text=q_data["question_text"],
            options=options_json,
            correct_answer=str(q_data["correct_answer"]),
            explanation=q_data.get("explanation", ""),
            topic=q_data.get("topic", "general"),
            question_type="text" if category == "dsa" else "mcq",
            time_limit=q_data.get("time_limit", 120 if category == "dsa" else 60)
        )
        db.add(db_question)
        db.commit()
        db.refresh(db_question)
        
        questions_to_return.append(QuizQuestionClientResponse(
            id=db_question.id,
            category=db_question.category,
            difficulty=db_question.difficulty,
            question_text=db_question.question_text,
            options=q_data.get("options"),
            topic=db_question.topic,
            question_type=db_question.question_type,
            time_limit=db_question.time_limit
        ))
        
    return questions_to_return


@router.post("/submit", response_model=QuizSubmitResponse)
async def submit_quiz_answer(
    submission: QuizSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Submits answer to a question, grades it, stores in database, and returns explanation"""
    question = db.query(QuizQuestion).filter(QuizQuestion.id == submission.question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    is_correct = False
    feedback_explanation = question.explanation or ""

    if question.question_type == 'mcq' or question.category == 'reasoning':
        user_ans = submission.answer.strip().upper()
        corr_ans = question.correct_answer.strip().upper()
        user_letter = user_ans[0] if user_ans else ""
        corr_letter = corr_ans[0] if corr_ans else ""
        is_correct = (user_letter == corr_letter)
    else:
        try:
            grading_result = await asyncio.to_thread(
                evaluate_dsa_code_with_llm,
                question_text=question.question_text,
                correct_answer=question.correct_answer,
                user_code=submission.answer,
                language=submission.language
            )
        except Exception as e:
            handle_llm_exception(e)
        is_correct = grading_result.get("is_correct", False)
        feedback_explanation = grading_result.get("explanation", question.explanation or "")

    attempt = QuizAttempt(
        user_id=current_user.id,
        question_id=question.id,
        user_answer=submission.answer,
        is_correct=is_correct,
        time_taken_seconds=submission.time_taken
    )
    db.add(attempt)
    db.commit()

    return QuizSubmitResponse(
        is_correct=is_correct,
        correct_answer=question.correct_answer,
        explanation=feedback_explanation
    )


@router.get("/role-quiz/{session_id}", response_model=RoleQuizResponse)
async def get_role_quiz(
    session_id: int,
    count: int = 20,
    db: Session = Depends(get_db)
):
    """Looks up ResumeSession, generates 20 role-specific quiz questions, saves to DB, returns client-safe list"""
    session = db.query(ResumeSession).filter(ResumeSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Resume session not found")

    try:
        raw_qs, detected_role = await generate_quiz_questions(session.job_description, session.resume_text, count)
    except Exception as e:
        handle_llm_exception(e)
    
    questions_to_return = []
    
    for q_data in raw_qs:
        if not isinstance(q_data, dict):
            logger.warning("Skipping invalid question data type in raw_qs")
            continue
            
        category = q_data.get("category", "general")
        difficulty = q_data.get("difficulty", "medium")
        question_text = q_data.get("question_text")
        correct_answer = q_data.get("correct_answer")
        
        if not question_text or correct_answer is None or _is_low_quality_question(q_data):
            logger.warning(f"Skipping malformed or low-quality quiz question: {q_data}")
            continue
            
        options_json = json.dumps(q_data.get("options")) if q_data.get("options") else None
        
        db_question = QuizQuestion(
            category=category,
            difficulty=difficulty,
            question_text=question_text,
            options=options_json,
            correct_answer=str(correct_answer),
            explanation=q_data.get("explanation", ""),
            topic=q_data.get("topic", "general"),
            session_id=session_id,
            question_type=q_data.get("question_type", "mcq"),
            time_limit=q_data.get("time_limit", 60)
        )
        db.add(db_question)
        db.commit()
        db.refresh(db_question)
        
        questions_to_return.append(QuizQuestionClientResponse(
            id=db_question.id,
            category=db_question.category,
            difficulty=db_question.difficulty,
            question_text=db_question.question_text,
            options=q_data.get("options"),
            topic=db_question.topic,
            question_type=db_question.question_type,
            time_limit=db_question.time_limit
        ))
        
    return RoleQuizResponse(
        detected_role=detected_role,
        questions=questions_to_return
    )


@router.post("/submit-answer", response_model=QuizSubmitAnswerResponse)
async def submit_quiz_answer_detailed(
    submission: QuizSubmitAnswerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Submits answer to a question, grades it, stores in database, and returns correct answer details & score_delta"""
    question = db.query(QuizQuestion).filter(QuizQuestion.id == submission.question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    is_correct = False
    feedback_explanation = question.explanation or ""

    if question.question_type == 'mcq':
        user_ans = submission.user_answer.strip().upper()
        corr_ans = question.correct_answer.strip().upper()
        user_letter = user_ans[0] if user_ans else ""
        corr_letter = corr_ans[0] if corr_ans else ""
        is_correct = (user_letter == corr_letter)
    else:
        # Evaluate text/DSA answers
        if not submission.user_answer.strip() or submission.user_answer == "I'd like to skip this question.":
            is_correct = False
            feedback_explanation = "Skipped question."
        else:
            try:
                grading_result = await asyncio.to_thread(
                    evaluate_dsa_code_with_llm,
                    question_text=question.question_text,
                    correct_answer=question.correct_answer,
                    user_code=submission.user_answer,
                    language=submission.language
                )
            except Exception as e:
                handle_llm_exception(e)
            is_correct = grading_result.get("is_correct", False)
            feedback_explanation = grading_result.get("explanation", question.explanation or "")

    attempt = QuizAttempt(
        user_id=current_user.id,
        question_id=question.id,
        user_answer=submission.user_answer,
        is_correct=is_correct,
        time_taken_seconds=submission.time_taken_seconds
    )
    db.add(attempt)
    db.commit()

    score_delta = 1 if is_correct else 0

    return QuizSubmitAnswerResponse(
        is_correct=is_correct,
        correct_answer=question.correct_answer,
        explanation=feedback_explanation,
        score_delta=score_delta
    )


@router.get("/session-results/{session_id}", response_model=SessionResultsResponse)
async def get_session_results(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Returns detailed quiz attempt results for a given session"""
    attempts = db.query(QuizAttempt).join(QuizQuestion).filter(
        QuizQuestion.session_id == session_id,
        QuizAttempt.user_id == current_user.id
    ).all()

    breakdown = {
        "dsa": {"correct": 0, "total": 0},
        "reasoning": {"correct": 0, "total": 0},
        "technical": {"correct": 0, "total": 0}
    }

    results = []
    for att in attempts:
        q = att.question
        
        results.append(AttemptedQuestionDetail(
            question_id=q.id,
            question_text=q.question_text,
            category=q.category,
            difficulty=q.difficulty,
            user_answer=att.user_answer,
            correct_answer=q.correct_answer,
            is_correct=att.is_correct,
            explanation=q.explanation or "",
            time_taken_seconds=att.time_taken_seconds
        ))

        cat = q.category
        if cat in breakdown:
            breakdown[cat]["total"] += 1
            if att.is_correct:
                breakdown[cat]["correct"] += 1

    return SessionResultsResponse(
        results=results,
        category_breakdown=breakdown
    )


@router.get("/leaderboard", response_model=List[LeaderboardItem])
async def get_leaderboard(db: Session = Depends(get_db)):
    """Returns top 10 users by total correct answers and average time"""
    results = db.query(
        User.email,
        func.sum(func.cast(QuizAttempt.is_correct, Integer)).label("correct_count"),
        func.avg(QuizAttempt.time_taken_seconds).label("avg_time")
    ).join(QuizAttempt, User.id == QuizAttempt.user_id)\
     .filter(QuizAttempt.is_correct == True)\
     .group_by(User.id)\
     .order_by(text("correct_count DESC, avg_time ASC"))\
     .limit(10).all()

    leaderboard = []
    for rank, row in enumerate(results, start=1):
        leaderboard.append(LeaderboardItem(
            rank=rank,
            email=row.email,
            correct_count=row.correct_count or 0,
            avg_time=round(float(row.avg_time or 0), 1)
        ))
    return leaderboard


@router.get("/my-stats", response_model=UserStatsResponse)
async def get_my_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Returns current user's quiz metrics (accuracy, streak, category stats)"""
    total_attempts = db.query(func.count(QuizAttempt.id))\
                       .filter(QuizAttempt.user_id == current_user.id).scalar() or 0
    correct_attempts = db.query(func.count(QuizAttempt.id))\
                         .filter(QuizAttempt.user_id == current_user.id, QuizAttempt.is_correct == True).scalar() or 0

    accuracy = (correct_attempts / total_attempts * 100) if total_attempts > 0 else 0.0

    categories = ['dsa', 'reasoning', 'technical']
    category_breakdown = {}
    
    for cat in categories:
        cat_total = db.query(func.count(QuizAttempt.id))\
                      .join(QuizQuestion, QuizQuestion.id == QuizAttempt.question_id)\
                      .filter(QuizAttempt.user_id == current_user.id, QuizQuestion.category == cat).scalar() or 0
        cat_correct = db.query(func.count(QuizAttempt.id))\
                        .join(QuizQuestion, QuizQuestion.id == QuizAttempt.question_id)\
                        .filter(QuizAttempt.user_id == current_user.id, QuizQuestion.category == cat, QuizAttempt.is_correct == True).scalar() or 0
        
        cat_acc = (cat_correct / cat_total * 100) if cat_total > 0 else 0.0
        category_breakdown[cat] = {
            "correct": cat_correct,
            "total": cat_total,
            "accuracy": round(cat_acc, 1)
        }

    unique_dates_query = db.query(cast(QuizAttempt.created_at, Date))\
                           .filter(QuizAttempt.user_id == current_user.id, QuizAttempt.is_correct == True)\
                           .distinct()\
                           .order_by(cast(QuizAttempt.created_at, Date).desc()).all()
    
    unique_dates = []
    for row in unique_dates_query:
        d = row[0]
        if isinstance(d, str):
            d = datetime.strptime(d, "%Y-%m-%d").date()
        elif isinstance(d, datetime):
            d = d.date()
        elif d is not None:
            # It's already a date object or equivalent
            pass
        if d:
            unique_dates.append(d)

    streak = 0
    today = date.today()
    yesterday = today - timedelta(days=1)

    if unique_dates:
        latest = unique_dates[0]
        if latest == today or latest == yesterday:
            streak = 1
            current_date = latest
            for d in unique_dates[1:]:
                if current_date - d == timedelta(days=1):
                    streak += 1
                    current_date = d
                elif current_date - d == timedelta(days=0):
                    continue
                else:
                    break

    return UserStatsResponse(
        accuracy=round(accuracy, 1),
        streak=streak,
        category_breakdown=category_breakdown
    )
