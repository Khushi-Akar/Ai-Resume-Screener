from fastapi import APIRouter, Depends, HTTPException, status, Request
from limiter import limiter
from sqlalchemy.orm import Session
from sqlalchemy import func, text, Integer, cast, Date
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime, date, timedelta
import json
import asyncio

from models.database import get_db, User, ResumeSession
from models.quiz_models import QuizQuestion, QuizAttempt
from models.schemas import QuizSubmitRequest, QuizSubmitAnswerRequest, SubjectQuizRequest, QuizSubmitBatchRequest, QuizSubmitBatchResponse, QuizGradedItem
from routers.auth import get_current_user
from services.quiz_generator import generate_quiz_questions, evaluate_dsa_code_with_llm, _is_low_quality_question, generate_subject_quiz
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
@limiter.limit("20/hour")
async def generate_quiz(
    request: Request,
    category: str,
    difficulty: str,
    count: int = 5,
    current_user: User = Depends(get_current_user),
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

@router.get("/suggested-subjects", response_model=List[str])
async def get_suggested_subjects(
    job_title: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns a list of at least 10 relevant subjects for the given job title.
    Uses a lightweight LLM call with a short timeout.
    Falls back to a keyword-matching list if the LLM call fails.
    """
    job_title_clean = job_title.strip()
    if not job_title_clean:
        raise HTTPException(status_code=400, detail="Job title must not be empty.")

    # 1. Broad role category keyword matching / fallback lists
    title_lower = job_title_clean.lower()
    
    # Check if technical
    is_tech = any(keyword in title_lower for keyword in [
        "engineer", "developer", "programmer", "analyst", "data scientist", "scientist", 
        "architect", "technical", "coding", "software", "devops", "cloud", "security", 
        "database", "systems", "web", "frontend", "backend", "fullstack", "full stack"
    ])

    # Core CS subjects that should be included for technical roles
    core_cs = ["DSA", "OOP", "DBMS", "OS", "CN", "Aptitude", "System Design"]

    # Fallback lists depending on role type (prioritizing tailored subjects first)
    if is_tech:
        if "data" in title_lower or "ml" in title_lower or "machine learning" in title_lower or "ai" in title_lower:
            fallbacks = ["Machine Learning", "Data Science", "Python Programming", "Statistics", "Deep Learning"] + core_cs
        elif "frontend" in title_lower or "react" in title_lower or "web" in title_lower or "ui" in title_lower or "ux" in title_lower:
            fallbacks = ["React", "JavaScript", "HTML & CSS", "Web Development", "State Management"] + core_cs
        elif "backend" in title_lower or "back end" in title_lower or "node" in title_lower or "django" in title_lower or "fastapi" in title_lower:
            fallbacks = ["Backend Development", "RESTful APIs", "Database Design", "Caching & Redis", "System Architecture"] + core_cs
        elif "security" in title_lower or "cyber" in title_lower:
            fallbacks = ["Network Security", "Cryptography", "Cybersecurity", "Ethical Hacking", "Application Security"] + core_cs
        elif "devops" in title_lower or "cloud" in title_lower or "aws" in title_lower:
            fallbacks = ["Cloud Computing", "Docker & Kubernetes", "CI/CD Pipelines", "Linux Administration", "Infrastructure as Code"] + core_cs
        else:
            fallbacks = ["Software Engineering", "Version Control (Git)", "Web Development", "Python Programming", "Agile Methodologies"] + core_cs
    else:
        # Non-technical fallback categories
        if "market" in title_lower or "sales" in title_lower or "seo" in title_lower:
            fallbacks = ["Digital Marketing", "SEO & SEM", "Brand Management", "Sales Strategies", "Content Writing", "Market Research", "Social Media Marketing", "Aptitude", "Business Communication", "Customer Relations"]
        elif "hr" in title_lower or "recruit" in title_lower or "talent" in title_lower or "people" in title_lower:
            fallbacks = ["Human Resources", "Talent Acquisition", "Employee Relations", "Labor Laws", "Performance Management", "Conflict Resolution", "Onboarding", "Aptitude", "Business Communication", "Organizational Behavior"]
        elif "finance" in title_lower or "accounting" in title_lower or "auditor" in title_lower or "bank" in title_lower:
            fallbacks = ["Financial Accounting", "Corporate Finance", "Taxation", "Auditing", "Excel & Data Analysis", "Aptitude", "Portfolio Management", "Risk Assessment", "Macroeconomics", "Business Communication"]
        elif "product" in title_lower or "project" in title_lower or "agile" in title_lower or "scrum" in title_lower:
            fallbacks = ["Product Management", "Project Management", "Agile & Scrum", "Roadmapping", "UX Fundamentals", "Market Analysis", "Business Communication", "Risk Management", "Data Analytics", "Aptitude"]
        else:
            # Generic non-tech
            fallbacks = ["Business Communication", "Aptitude", "Project Management", "Problem Solving", "Time Management", "Leadership", "Customer Service", "Critical Thinking", "Excel Basics", "Team Collaboration"]

    # 2. Try LLM call with short timeout
    prompt = f"""
You are an expert curriculum designer and technical interviewer.
Suggest a list of at least 10 relevant subjects/topics for a quiz assessing a candidate for the job title: "{job_title_clean}".

Rules:
1. Return at least 10 subjects.
2. For technical/engineering roles, you MUST include the core CS fundamentals: "DSA", "OOP", "DBMS", "OS", "CN", "Aptitude", "System Design" alongside role-specific ones (e.g. "React", "Docker", "Machine Learning" depending on the role).
3. For non-technical roles (e.g. Marketing, HR, Finance), do NOT force CS topics; instead, return sensible role-relevant subjects (e.g. "Digital Marketing", "Labor Laws", etc.).
4. Return ONLY a JSON object containing a list of strings:
{{
  "subjects": ["Subject 1", "Subject 2", ...]
}}
5. Do not include markdown formatting or commentary. Just raw valid JSON.
"""
    try:
        from services.llm_service import _call_openrouter_api, _clean_json_response
        response = await asyncio.to_thread(
            _call_openrouter_api,
            messages=[
                {"role": "system", "content": "You are a curriculum design assistant that outputs only raw, valid JSON arrays of strings."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.2,
            timeout=8.0,  # Short timeout since this is just a list
            max_tokens=500,
            response_format={"type": "json_object"}
        )
        content = response.choices[0].message.content if (response.choices and response.choices[0].message) else None
        if content:
            parsed_data = _clean_json_response(content)
            if isinstance(parsed_data, dict) and "subjects" in parsed_data:
                subjects_list = [str(s).strip() for s in parsed_data["subjects"] if s]
                # Ensure it has at least 10 items; if not, merge with fallback
                if len(subjects_list) >= 10:
                    # If tech role, make sure core_cs are included in case LLM missed them
                    if is_tech:
                        for core in core_cs:
                            if core not in subjects_list:
                                subjects_list.append(core)
                    return subjects_list
    except Exception as e:
        logger.error(f"Failed to fetch suggested subjects via LLM: {e}. Using fallback.")

    # Return fallback
    return fallbacks


@router.post("/subject-quiz", response_model=List[QuizQuestionClientResponse])
@limiter.limit("20/hour")
async def create_subject_quiz(
    request: Request,
    request_data: SubjectQuizRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Generates a personalized subject-based MCQ quiz based on job title and selected subjects.
    Computes total count, calls generator, saves to DB, returns client-safe list.
    """
    if not request_data.subjects:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Subjects list must not be empty."
        )
            
    # Compute question count: 15 + (len(subjects) - 1) * 5
    count = 15 + (len(request_data.subjects) - 1) * 5
    
    try:
        raw_qs, _ = await generate_subject_quiz(
            job_title=request_data.job_title,
            subjects=request_data.subjects,
            count=count
        )
    except Exception as e:
        handle_llm_exception(e)
        
    questions_to_return = []
    
    for q_data in raw_qs:
        if not isinstance(q_data, dict):
            logger.warning("Skipping invalid question data type in raw_qs")
            continue
            
        category = q_data.get("category", "technical")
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
            session_id=None,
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
        
    return questions_to_return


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


@router.post("/submit-batch", response_model=QuizSubmitBatchResponse)
async def submit_quiz_batch(
    submission: QuizSubmitBatchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Grades a batch of quiz answers, records attempts in database, and returns correct answer explanations."""
    results = []
    
    # Pre-fetch all relevant questions to avoid N+1 queries
    question_ids = [ans.question_id for ans in submission.answers]
    questions = db.query(QuizQuestion).filter(QuizQuestion.id.in_(question_ids)).all()
    questions_map = {q.id: q for q in questions}

    for ans in submission.answers:
        question = questions_map.get(ans.question_id)
        if not question:
            continue

        is_correct = False
        feedback_explanation = question.explanation or ""

        if question.question_type == 'mcq':
            user_ans = ans.user_answer.strip().upper()
            corr_ans = question.correct_answer.strip().upper()
            user_letter = user_ans[0] if user_ans else ""
            corr_letter = corr_ans[0] if corr_ans else ""
            is_correct = (user_letter == corr_letter)
        else:
            if not ans.user_answer.strip() or ans.user_answer == "I'd like to skip this question.":
                is_correct = False
                feedback_explanation = "Skipped question."
            else:
                user_ans = ans.user_answer.strip().lower()
                corr_ans = question.correct_answer.strip().lower()
                is_correct = (user_ans == corr_ans)
                feedback_explanation = question.explanation or ""

        attempt = QuizAttempt(
            user_id=current_user.id,
            question_id=question.id,
            user_answer=ans.user_answer,
            is_correct=is_correct,
            time_taken_seconds=ans.time_taken_seconds
        )
        db.add(attempt)

        results.append(QuizGradedItem(
            question_id=question.id,
            is_correct=is_correct,
            correct_answer=question.correct_answer,
            explanation=feedback_explanation,
            user_answer=ans.user_answer,
            time_taken_seconds=ans.time_taken_seconds
        ))

    db.commit()
    return QuizSubmitBatchResponse(results=results)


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


def _mask_email(email: str) -> str:
    if not email or "@" not in email:
        return email
    local_part, domain = email.split("@", 1)
    if len(local_part) <= 2:
        masked_local = (local_part[:1] if local_part else "") + "***"
    else:
        masked_local = local_part[:2] + "***"
    return f"{masked_local}@{domain}"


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
            email=_mask_email(row.email),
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
