from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List
import logging

from models.database import get_db, ResumeSession
from routers.auth import get_current_user
from services.rag_service import store_job_posting, find_matching_jobs

router = APIRouter(prefix="/api/jobs", tags=["jobs"])

logger = logging.getLogger(__name__)

# =========================
# Pydantic Schemas
# =========================
class JobAddRequest(BaseModel):
    title: str
    company: str
    description: str
    location: str = "Remote"
    salary_range: str = "Not Specified"
    source_url: str = ""

class JobRecommendationResponse(BaseModel):
    id: str
    title: str
    company: str
    description: str
    match_score: float
    location: str
    salary_range: str
    source_url: str = ""

# =========================
# Router Endpoints
# =========================

FALLBACK_JOBS = [
    {
        "id": "fallback-1",
        "title": "Software Engineer - Python",
        "company": "Tech Innovations",
        "description": "Looking for a Software Engineer with expertise in Python, FastAPI, and PostgreSQL. You will design, build, and maintain APIs, integrate third-party services, and write clean, maintainable backend code. Docker and cloud deployment experience are a plus.",
        "location": "Remote",
        "salary_range": "$110,000 - $140,000",
        "match_score": 75.0,
        "source_url": ""
    },
    {
        "id": "fallback-2",
        "title": "Data Scientist",
        "company": "Data Insights Corp",
        "description": "We are seeking a Data Scientist to analyze complex datasets, build machine learning models, and present insights to stakeholders. You must have strong skills in Python, Pandas, Scikit-Learn, and SQL. Communication skills are key.",
        "location": "New York, NY",
        "salary_range": "$120,000 - $150,000",
        "match_score": 68.0,
        "source_url": ""
    },
    {
        "id": "fallback-3",
        "title": "Machine Learning Engineer",
        "company": "Future AI",
        "description": "Join our AI research team to build and train state-of-the-art NLP and computer vision models. Experience with PyTorch, TensorFlow, and deploying deep learning models in cloud platforms is required.",
        "location": "San Francisco, CA",
        "salary_range": "$135,000 - $170,000",
        "match_score": 82.0,
        "source_url": ""
    }
]


@router.post("/add")
def add_job_posting(
    job: JobAddRequest,
    current_user=Depends(get_current_user)
):
    """
    Add a new job posting description to the vector database pool.
    """
    if not current_user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: Admin access only"
        )

    title = job.title.strip()
    company = job.company.strip()
    description = job.description.strip()
    location = job.location.strip()
    salary_range = job.salary_range.strip()
    source_url = (job.source_url or "").strip()
    
    if not title or not company or not description:
        raise HTTPException(
            status_code=400,
            detail="Title, company, and description cannot be empty"
        )
        
    try:
        store_job_posting(title, company, description, location, salary_range, source_url)
        return {"message": "Job posting added successfully"}
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save job posting: {str(e)}"
        )


@router.get("/recommendations/{session_id}", response_model=List[JobRecommendationResponse])
def get_job_recommendations(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get top 5 semantic job recommendations matching the resume text from this session.
    """
    session = db.query(ResumeSession).filter(ResumeSession.id == session_id).first()
    
    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )
        
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: You can only view recommendations for your own session"
        )
        
    if not session.resume_text or len(session.resume_text.strip()) == 0:
        raise HTTPException(
            status_code=400,
            detail="This session does not contain any extracted resume text"
        )
        
    try:
        recommendations = find_matching_jobs(session.resume_text, top_k=5)
        if not recommendations:
            logger.info("[JOBS ROUTER] ChromaDB query succeeded but returned no jobs. Returning fallback jobs.")
            return FALLBACK_JOBS
        return recommendations
    except Exception as e:
        logger.warning("[JOBS ROUTER] Failed to query ChromaDB: %s. Returning fallback jobs.", e)
        return FALLBACK_JOBS
