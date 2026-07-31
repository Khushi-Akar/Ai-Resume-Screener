"""
conversational_router.py
Add this as: backend/routers/conversation.py

New API endpoints for conversational interview:
  POST /api/conversation/start/{session_id}     — AI asks first question
  POST /api/conversation/respond/{session_id}   — submit answer, get next question
  GET  /api/conversation/history/{session_id}   — full conversation
  POST /api/conversation/evaluate/{session_id}  — get final evaluation
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import Column, Integer, Text, String, DateTime, ForeignKey, Float
from pydantic import BaseModel
from datetime import datetime
import json
import asyncio

from models.database import get_db, ResumeSession, Base, engine
from routers.auth import get_current_user
from services.conversational_interview import (
    start_interview,
    get_next_question,
    evaluate_full_interview,
    FALLBACK_EVALUATION,
)
from services.llm_service import handle_llm_exception

router = APIRouter(prefix="/api/conversation", tags=["conversation"])


# ── New DB model for conversation turns ──────────────────────────────────────
class ConversationTurn(Base):
    __tablename__ = "conversation_turns"

    id           = Column(Integer, primary_key=True, index=True)
    session_id   = Column(Integer, ForeignKey("resume_sessions.id"))
    role         = Column(String)        # 'interviewer' | 'candidate'
    content      = Column(Text)          # the message text
    topic        = Column(String, nullable=True)
    category     = Column(String, nullable=True)
    difficulty   = Column(String, nullable=True)
    action       = Column(String, nullable=True)  # FOLLOW_UP | PROBE | PIVOT | CLOSE
    answer_score = Column(Float, nullable=True)
    created_at   = Column(DateTime, default=datetime.utcnow)


# Create the table if it doesn't exist
Base.metadata.create_all(bind=engine)


# ── Pydantic schemas ──────────────────────────────────────────────────────────
class AnswerSubmission(BaseModel):
    answer: str


class TurnResponse(BaseModel):
    action:           str
    question:         str
    topic:            str
    category:         str
    difficulty:       str
    question_number:  int
    is_last:          bool
    closing_message:  str = ""


# ── Helpers ───────────────────────────────────────────────────────────────────
def get_session_or_404(session_id: int, db: Session) -> ResumeSession:
    session = db.query(ResumeSession).filter(ResumeSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


def get_history(session_id: int, db: Session) -> list:
    turns = db.query(ConversationTurn).filter(
        ConversationTurn.session_id == session_id
    ).order_by(ConversationTurn.id).all()

    return [
        {
            "role":       t.role,
            "content":    t.content,
            "topic":      t.topic,
            "category":   t.category,
            "difficulty": t.difficulty,
            "action":     t.action,
        }
        for t in turns
    ]


def count_questions(session_id: int, db: Session) -> int:
    return db.query(ConversationTurn).filter(
        ConversationTurn.session_id == session_id,
        ConversationTurn.role == "interviewer"
    ).count()


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/start/{session_id}")
async def start_conversation(
    session_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    """
    Start a new conversational interview.
    AI generates the first question based on resume + JD.
    Clears any previous conversation for this session.
    """
    try:
        session = get_session_or_404(session_id, db)
        if session.user_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Forbidden: You do not own this session"
            )

        # Clear previous conversation
        db.query(ConversationTurn).filter(
            ConversationTurn.session_id == session_id
        ).delete()
        db.commit()

        try:
            result = await asyncio.to_thread(
                start_interview, session.resume_text, session.job_description
            )
        except Exception as e:
            handle_llm_exception(e)

        # Save interviewer turn
        turn = ConversationTurn(
            session_id = session_id,
            role       = "interviewer",
            content    = result.get("question", ""),
            topic      = result.get("topic", "intro"),
            category   = result.get("category", "technical"),
            difficulty = result.get("difficulty", "easy"),
            action     = result.get("action", "PIVOT"),
        )
        db.add(turn)
        db.commit()

        return {
            "action":          result.get("action", "PIVOT"),
            "question":        result.get("question", ""),
            "topic":           result.get("topic", "intro"),
            "category":        result.get("category", "technical"),
            "difficulty":      result.get("difficulty", "easy"),
            "question_number": 1,
            "is_last":         False,
            "closing_message": "",
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/respond/{session_id}")
async def submit_response(
    session_id: int,
    body: AnswerSubmission,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    """
    Submit candidate's answer → AI evaluates it in context and
    returns the next question (or closes the interview).
    """
    try:
        session  = get_session_or_404(session_id, db)
        if session.user_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Forbidden: You do not own this session"
            )
        history  = get_history(session_id, db)
        q_count  = count_questions(session_id, db)

        if not history:
            raise HTTPException(
                status_code=400,
                detail="No conversation started. Call /start first."
            )

        # Save candidate's answer
        candidate_turn = ConversationTurn(
            session_id = session_id,
            role       = "candidate",
            content    = body.answer,
        )
        db.add(candidate_turn)
        db.commit()

        MAX_QUESTIONS = 9

        try:
            result = await asyncio.to_thread(
                get_next_question,
                conversation_history = history,
                candidate_answer     = body.answer,
                resume_text          = session.resume_text,
                job_description      = session.job_description,
                question_number      = q_count + 1,
                max_questions        = MAX_QUESTIONS,
            )
        except Exception as e:
            handle_llm_exception(e)

        action   = result.get("action", "PIVOT")
        is_close = action == "CLOSE" or q_count >= MAX_QUESTIONS

        if not is_close:
            # Save AI's next question
            interviewer_turn = ConversationTurn(
                session_id = session_id,
                role       = "interviewer",
                content    = result.get("question", ""),
                topic      = result.get("topic", ""),
                category   = result.get("category", "technical"),
                difficulty = result.get("difficulty", "medium"),
                action     = action,
            )
            db.add(interviewer_turn)
            db.commit()

        return {
            "action":          action,
            "question":        result.get("question", ""),
            "topic":           result.get("topic", ""),
            "category":        result.get("category", "technical"),
            "difficulty":      result.get("difficulty", "medium"),
            "question_number": q_count + 1,
            "is_last":         is_close,
            "closing_message": result.get("closing_message", ""),
            # Action badge for UI
            "action_label": {
                "FOLLOW_UP": "Following up on your answer...",
                "PROBE":     "Interesting — tell me more...",
                "PIVOT":     "Moving to next topic",
                "CLOSE":     "Interview complete",
            }.get(action, ""),
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/history/{session_id}")
async def get_conversation_history(
    session_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    """Return the full conversation transcript"""
    try:
        session = get_session_or_404(session_id, db)
        if session.user_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Forbidden: You do not own this session"
            )
        history = get_history(session_id, db)
        return {"session_id": session_id, "turns": history, "total": len(history)}
    except Exception as e:
        import traceback
        traceback.print_exc()
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/evaluate/{session_id}")
async def evaluate_interview(
    session_id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    """
    Generate a comprehensive evaluation of the FULL conversation.
    Call this after the interview closes.
    """
    try:
        session = get_session_or_404(session_id, db)
        if session.user_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Forbidden: You do not own this session"
            )
        history = get_history(session_id, db)

        if len(history) < 2:
            raise HTTPException(status_code=400, detail="Not enough conversation to evaluate")

        try:
            evaluation = await asyncio.to_thread(
                evaluate_full_interview,
                conversation_history = history,
                resume_text          = session.resume_text,
                job_description      = session.job_description,
            )
        except Exception as e:
            handle_llm_exception(e)

        return {"session_id": session_id, "evaluation": evaluation}
    except Exception as e:
        import traceback
        traceback.print_exc()
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=str(e))
