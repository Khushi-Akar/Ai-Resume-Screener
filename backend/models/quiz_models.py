from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from models.database import Base

class QuizQuestion(Base):
    """Stores generated quiz questions for DSA or Logical Reasoning"""
    
    __tablename__ = "quiz_questions"

    id = Column(Integer, primary_key=True, index=True)
    category = Column(String, nullable=False)  # 'dsa' or 'reasoning'
    difficulty = Column(String, nullable=False)  # 'easy', 'medium', 'hard'
    question_text = Column(Text, nullable=False)
    options = Column(Text, nullable=True)  # JSON-serialized list of strings for MCQs
    correct_answer = Column(Text, nullable=False)  # MCQ answer text or reference DSA code
    explanation = Column(Text, nullable=True)
    topic = Column(String, nullable=False)  # e.g. 'arrays', 'logical-sequences'
    session_id = Column(Integer, ForeignKey("resume_sessions.id"), nullable=True)
    question_type = Column(String, nullable=True)  # 'mcq' or 'text'
    time_limit = Column(Integer, nullable=True)  # time limit in seconds


class QuizAttempt(Base):
    """Stores user quiz attempts and grading results"""
    
    __tablename__ = "quiz_attempts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    question_id = Column(Integer, ForeignKey("quiz_questions.id"), nullable=False)
    user_answer = Column(Text, nullable=False)
    is_correct = Column(Boolean, nullable=False)
    time_taken_seconds = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))

    # Relationships
    user = relationship("User")
    question = relationship("QuizQuestion")
