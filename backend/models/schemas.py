from pydantic import BaseModel, EmailStr
from typing import List, Optional
from datetime import datetime


# =========================
# Auth Schemas
# =========================

class UserCreate(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    email: str
    created_at: datetime
    email_notifications_enabled: bool

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str


# =========================
# Resume Schemas
# =========================

class ResumeScoreRequest(BaseModel):
    job_description: str


class SkillAnalysis(BaseModel):
    matched_skills: List[str]
    missing_skills: List[str]


class ResumeMistake(BaseModel):
    quote: str
    category: str
    explanation: str


class ScoreResponse(BaseModel):
    session_id: int
    fit_score: float
    job_title: str
    matched_skills: List[str]
    missing_skills: List[str]
    summary: str
    recommendations: List[str]
    improved_skills: Optional[List[str]] = []
    down_skills: Optional[List[str]] = []
    mistakes: Optional[List[ResumeMistake]] = []
    created_at: datetime
    jd_used: bool = True


class SessionHistoryItem(BaseModel):
    session_id: int
    fit_score: float
    job_title: str
    matched_skills: List[str]
    missing_skills: List[str]
    summary: str
    created_at: datetime


# =========================
# Interview Schemas
# =========================

class QuestionResponse(BaseModel):
    id: int
    question_text: str
    category: str
    difficulty: str


class AnswerSubmission(BaseModel):
    question_id: int
    answer_transcript: str


class FeedbackResponse(BaseModel):
    question_id: int
    answer_score: float
    feedback: str
    strengths: List[str]
    improvements: List[str]
    interview_done: bool = False
    next_question: Optional[QuestionResponse] = None


class QuestionReview(BaseModel):
    id: int
    question: str
    category: str
    difficulty: str
    score: float
    feedback: str


class InterviewSummaryResponse(BaseModel):
    total_questions: int
    answered: int
    average_score: float
    strengths: List[str]
    improvements: List[str]
    missing_skills: List[str]
    questions: List[QuestionReview]


# =========================
# Quiz Schemas
# =========================

class QuizSubmitRequest(BaseModel):
    question_id: int
    answer: str
    time_taken: int
    language: Optional[str] = None


class QuizSubmitAnswerRequest(BaseModel):
    question_id: int
    user_answer: str
    time_taken_seconds: int
    language: Optional[str] = None


class SubjectQuizRequest(BaseModel):
    job_title: str
    subjects: List[str]
    
class TailorForJDRequest(BaseModel):
    job_description: str
    job_title: Optional[str] = None

class TailorForJDResponse(BaseModel):
    tailored_id: int
    full_name: str
    matched_keywords: List[str]
    missing_keywords: List[str]
    tailoring_note: str
    created_at: datetime
    jd_used: bool = True


class ATSCheckResponse(BaseModel):
    session_id: int
    is_parseable: bool
    sections_detected: List[str]
    contact_info_found: bool
    layout_issues: List[str]
    overall_pass: bool
    suggestions: List[str]
    ats_score: int
    created_at: datetime


class ContentIssueItem(BaseModel):
    quote: str
    category: str
    explanation: str
    suggested_fix: str


class ContentAnalysisResponse(BaseModel):
    session_id: int
    parseability_score: Optional[int] = None
    content_score: int
    summary_critique: str
    flagged_issues: List[ContentIssueItem]
    created_at: datetime


class QuizAnswerItem(BaseModel):
    question_id: int
    user_answer: str
    time_taken_seconds: int

class QuizSubmitBatchRequest(BaseModel):
    answers: List[QuizAnswerItem]

class QuizGradedItem(BaseModel):
    question_id: int
    is_correct: bool
    correct_answer: str
    explanation: str
    user_answer: str
    time_taken_seconds: int

class QuizSubmitBatchResponse(BaseModel):
    results: List[QuizGradedItem]

