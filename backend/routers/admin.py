from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func, text
from datetime import date, timedelta, datetime
import json
from collections import Counter

from models.database import get_db, User, ResumeSession, InterviewQuestion
from routers.auth import get_current_user

router = APIRouter(prefix="/api/admin", tags=["admin"])

@router.get("/analytics")
def get_analytics(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Admin-only endpoint providing aggregated analytics.
    """
    if not current_user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: Admin access only"
        )
        
    # 1. Total KPI Metrics
    total_users = db.query(User).count()
    total_uploads = db.query(ResumeSession).count()
    
    # Count distinct sessions with at least one user response as a completed interview
    total_interviews = (
        db.query(func.count(func.distinct(InterviewQuestion.session_id)))
        .filter(InterviewQuestion.user_answer != None)
        .scalar() or 0
    )
    
    avg_score = db.query(func.avg(ResumeSession.fit_score)).scalar() or 0.0
    avg_score = round(float(avg_score), 1)

    # 2. Top 10 Missing Skills
    missing_skills_records = db.query(ResumeSession.missing_skills).all()
    skills_counter = Counter()
    
    for record in missing_skills_records:
        if record[0]:
            try:
                skills_list = json.loads(record[0])
                if isinstance(skills_list, list):
                    # Clean and normalize strings
                    skills_counter.update([str(s).strip().upper() for s in skills_list if s])
            except Exception:
                pass
                
    top_missing_skills = [
        {"skill": skill, "count": count}
        for skill, count in skills_counter.most_common(10)
    ]

    # 3. Score Distribution Buckets
    bucket_0_40 = db.query(ResumeSession).filter(ResumeSession.fit_score >= 0, ResumeSession.fit_score < 40).count()
    bucket_40_60 = db.query(ResumeSession).filter(ResumeSession.fit_score >= 40, ResumeSession.fit_score < 60).count()
    bucket_60_80 = db.query(ResumeSession).filter(ResumeSession.fit_score >= 60, ResumeSession.fit_score < 80).count()
    bucket_80_100 = db.query(ResumeSession).filter(ResumeSession.fit_score >= 80, ResumeSession.fit_score <= 100).count()
    
    score_distribution = [
        {"name": "0-40 (Needs Work)", "value": bucket_0_40},
        {"name": "40-60 (Fair)", "value": bucket_40_60},
        {"name": "60-80 (Good)", "value": bucket_60_80},
        {"name": "80-100 (Excellent)", "value": bucket_80_100}
    ]

    # 4. Daily Upload Trend (Last 30 Days)
    today = date.today()
    start_date = today - timedelta(days=29)
    
    # Query sqlite dates
    daily_uploads_query = db.query(
        func.date(ResumeSession.created_at).label("upload_date"),
        func.count(ResumeSession.id).label("count")
    ).filter(
        ResumeSession.created_at >= datetime.combine(start_date, datetime.min.time())
    ).group_by(
        text("upload_date")
    ).all()
    
    uploads_dict = {row.upload_date: row.count for row in daily_uploads_query}
    
    daily_trend = []
    for i in range(30):
        current_day = start_date + timedelta(days=i)
        current_day_str = current_day.strftime("%Y-%m-%d")
        count = uploads_dict.get(current_day_str, 0)
        daily_trend.append({
            "date": current_day.strftime("%b %d"),
            "uploads": count
        })

    return {
        "kpis": {
            "total_users": total_users,
            "total_uploads": total_uploads,
            "total_interviews": total_interviews,
            "avg_score": avg_score
        },
        "top_missing_skills": top_missing_skills,
        "score_distribution": score_distribution,
        "daily_trend": daily_trend
    }
