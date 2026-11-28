from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    String,
    Float,
    DateTime,
    Text,
    ForeignKey,
    Boolean
)
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from datetime import datetime, timezone
from sqlalchemy import text
import os
from pathlib import Path
from dotenv import load_dotenv

_backend_env = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_backend_env if _backend_env.exists() else None)

# SQLite database

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./resumedb.db")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

# Create database engine
engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args
)

# Session factory
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

# Base class
Base = declarative_base()


class User(Base):
    """Stores registered users"""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    is_admin = Column(Boolean, default=False)
    email_notifications_enabled = Column(Boolean, default=True)

    sessions = relationship(
        "ResumeSession",
        back_populates="user"
    )


class ResumeSession(Base):
    """Stores resume analysis sessions"""

    __tablename__ = "resume_sessions"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        index=True
    )

    version = Column(Integer, default=1)
    parent_session_id = Column(
        Integer,
        ForeignKey("resume_sessions.id"),
        nullable=True
    )

    resume_text = Column(Text)
    job_description = Column(Text)

    fit_score = Column(Float)

    matched_skills = Column(Text)
    missing_skills = Column(Text)

    summary = Column(Text)
    mistakes = Column(Text, nullable=True)
    recommendations = Column(Text, nullable=True)
    job_title = Column(String, nullable=False, default="")

    is_ats_check = Column(Boolean, default=False, nullable=True)
    is_parseable = Column(Boolean, nullable=True)
    sections_detected = Column(Text, nullable=True)
    contact_info_found = Column(Boolean, nullable=True)
    layout_issues = Column(Text, nullable=True)
    overall_pass = Column(Boolean, nullable=True)
    suggestions = Column(Text, nullable=True)
    ats_score = Column(Integer, nullable=True)
    content_score = Column(Integer, nullable=True)
    summary_critique = Column(Text, nullable=True)
    content_issues = Column(Text, nullable=True)
    jd_used = Column(Boolean, default=True, nullable=True)

    created_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc)
    )

    user = relationship(
        "User",
        back_populates="sessions"
    )

    questions = relationship(
        "InterviewQuestion",
        back_populates="session"
    )


class InterviewQuestion(Base):
    """Stores generated interview questions"""

    __tablename__ = "interview_questions"

    id = Column(Integer, primary_key=True, index=True)

    session_id = Column(
        Integer,
        ForeignKey("resume_sessions.id"),
        index=True
    )

    question_text = Column(Text)

    category = Column(String)
    difficulty = Column(String)

    user_answer = Column(Text, nullable=True)

    ai_feedback = Column(Text, nullable=True)

    answer_score = Column(Float, nullable=True)
    strengths = Column(Text, nullable=True)
    improvements = Column(Text, nullable=True)


    session = relationship(
        "ResumeSession",
        back_populates="questions"
    )
class TailoredResume(Base):
    """Stores JD-specific tailored resume versions, separate from the general fixed-resume flow"""
    __tablename__ = "tailored_resumes"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("resume_sessions.id"), index=True)
    job_title = Column(String, nullable=True)
    job_description = Column(Text)
    resume_data = Column(Text)          # JSON blob: the tailored resume structure
    matched_keywords = Column(Text)     # JSON list
    missing_keywords = Column(Text)     # JSON list
    tailoring_note = Column(Text)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    jd_used = Column(Boolean, default=True, nullable=True)

    session = relationship("ResumeSession")


class ConversationTurn(Base):
    __tablename__ = "conversation_turns"

    id           = Column(Integer, primary_key=True, index=True)
    session_id   = Column(Integer, ForeignKey("resume_sessions.id"), index=True)
    role         = Column(String)        # 'interviewer' | 'candidate'
    content      = Column(Text)          # the message text
    topic        = Column(String, nullable=True)
    category     = Column(String, nullable=True)
    difficulty   = Column(String, nullable=True)
    action       = Column(String, nullable=True)  # FOLLOW_UP | PROBE | PIVOT | CLOSE
    answer_score = Column(Float, nullable=True)
    created_at   = Column(DateTime, default=lambda: datetime.now(timezone.utc))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables():
    import models.quiz_models
    Base.metadata.create_all(bind=engine)
    # Check if mistakes column exists in resume_sessions table
    from sqlalchemy import inspect
    inspector = inspect(engine)
    columns = [col['name'] for col in inspector.get_columns('resume_sessions')]
    if 'mistakes' not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE resume_sessions ADD COLUMN mistakes TEXT"))
    if 'recommendations' not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE resume_sessions ADD COLUMN recommendations TEXT"))
    if 'version' not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE resume_sessions ADD COLUMN version INTEGER DEFAULT 1"))
    if 'parent_session_id' not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE resume_sessions ADD COLUMN parent_session_id INTEGER REFERENCES resume_sessions(id)"))
    if 'ats_score' not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE resume_sessions ADD COLUMN ats_score INTEGER"))
    if 'content_score' not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE resume_sessions ADD COLUMN content_score INTEGER"))
    if 'summary_critique' not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE resume_sessions ADD COLUMN summary_critique TEXT"))
    if 'content_issues' not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE resume_sessions ADD COLUMN content_issues TEXT"))
    q_columns = [col['name'] for col in inspector.get_columns('interview_questions')]
    if 'strengths' not in q_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE interview_questions ADD COLUMN strengths TEXT"))
    if 'improvements' not in q_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE interview_questions ADD COLUMN improvements TEXT"))
            
    # Migration for users table
    u_columns = [col['name'] for col in inspector.get_columns('users')]
    if 'is_admin' not in u_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE users ADD COLUMN is_admin BOOLEAN DEFAULT 0"))
    if 'email_notifications_enabled' not in u_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE users ADD COLUMN email_notifications_enabled BOOLEAN DEFAULT 1"))

    # Migration for quiz_questions table
    qq_columns = [col['name'] for col in inspector.get_columns('quiz_questions')]
    if 'session_id' not in qq_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE quiz_questions ADD COLUMN session_id INTEGER REFERENCES resume_sessions(id)"))
    if 'question_type' not in qq_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE quiz_questions ADD COLUMN question_type TEXT"))
    if 'time_limit' not in qq_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE quiz_questions ADD COLUMN time_limit INTEGER"))

