from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    String,
    Float,
    DateTime,
    Text,
    ForeignKey
)
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from datetime import datetime
from sqlalchemy import text
import os

# SQLite database

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./resumedb.db")

# Create database engine
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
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
    created_at = Column(DateTime, default=datetime.utcnow)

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
        ForeignKey("users.id")
    )

    resume_text = Column(Text)
    job_description = Column(Text)

    fit_score = Column(Float)

    matched_skills = Column(Text)
    missing_skills = Column(Text)

    summary = Column(Text)
    mistakes = Column(Text, nullable=True)
    recommendations = Column(Text, nullable=True)

    created_at = Column(
        DateTime,
        default=datetime.utcnow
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
        ForeignKey("resume_sessions.id")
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


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables():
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
    q_columns = [col['name'] for col in inspector.get_columns('interview_questions')]
    if 'strengths' not in q_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE interview_questions ADD COLUMN strengths TEXT"))
    if 'improvements' not in q_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE interview_questions ADD COLUMN improvements TEXT"))

