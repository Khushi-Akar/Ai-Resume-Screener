import datetime
import logging
from sqlalchemy.orm import Session
from apscheduler.schedulers.background import BackgroundScheduler
from models.database import SessionLocal, User, ResumeSession
from services.email_service import send_weekly_digest, generate_weekly_quiz_challenge_prompt

logger = logging.getLogger(__name__)

def calculate_user_weekly_stats(db: Session, user_id: int):
    """
    Computes user stats (streak days, fit score trend) over the last 7 days.
    """
    one_week_ago = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) - datetime.timedelta(days=7)
    
    # 1. Practice Streak: find all unique dates the user was active in the past 7 days
    active_dates = set()
    
    # Check Resume sessions
    sessions = db.query(ResumeSession).filter(
        ResumeSession.user_id == user_id,
        ResumeSession.created_at >= one_week_ago
    ).order_by(ResumeSession.created_at.asc()).all()
    
    for s in sessions:
        active_dates.add(s.created_at.date())
        
    # Check Quiz attempts (if table exists)
    try:
        from models.quiz_models import QuizAttempt
        quiz_attempts = db.query(QuizAttempt).filter(
            QuizAttempt.user_id == user_id,
            QuizAttempt.created_at >= one_week_ago
        ).all()
        for q in quiz_attempts:
            active_dates.add(q.created_at.date())
    except Exception as e:
        logger.error("[SchedulerService] Error fetching quiz attempts: %s", e)
        
    streak = len(active_dates)
    
    # 2. Fit Score Trend
    if not sessions:
        score_trend = "No resume uploads this week"
    elif len(sessions) == 1:
        score_trend = f"Single upload: {sessions[0].fit_score}%"
    else:
        first_score = sessions[0].fit_score or 0.0
        last_score = sessions[-1].fit_score or 0.0
        diff = last_score - first_score
        sign = "+" if diff >= 0 else ""
        score_trend = f"{first_score}% -> {last_score}% ({sign}{round(diff, 1)}%)"
        
    return streak, score_trend

def send_weekly_digests_job():
    """
    Job that runs weekly to compile stats and email digests to opted-in users.
    """
    logger.info("[SchedulerService] Running weekly digest scheduled job...")
    db = SessionLocal()
    try:
        # Find all users with email notifications enabled
        users = db.query(User).filter(User.email_notifications_enabled == True).all()
        if not users:
            logger.info("[SchedulerService] No users opted into email notifications.")
            return
            
        # Generate a single challenge prompt for the weekly digest run to minimize LLM overhead
        challenge_prompt = generate_weekly_quiz_challenge_prompt()
        try:
            logger.info("[SchedulerService] Generated weekly challenge: '%s'", challenge_prompt)
        except Exception:
            logger.info("[SchedulerService] Generated weekly challenge (content has non-ascii characters)")
        
        for user in users:
            try:
                streak, score_trend = calculate_user_weekly_stats(db, user.id)
                stats = {
                    "streak": streak,
                    "score_trend": score_trend,
                    "quiz_challenge": challenge_prompt
                }
                try:
                    logger.info("[SchedulerService] Sending digest to %s: streak=%s, trend='%s'", user.email, streak, score_trend)
                except Exception:
                    logger.info("[SchedulerService] Sending digest to %s (details hidden due to encoding)", user.email)
                send_weekly_digest(user.email, stats)
            except Exception as e:
                logger.error("[SchedulerService] Failed sending digest to %s: %s", user.email, e)
                
    except Exception as e:
        logger.error("[SchedulerService] Error running weekly digest job: %s", e)
    finally:
        db.close()

def start_scheduler():
    """
    Initializes and starts the BackgroundScheduler.
    """
    import os
    if os.getenv("ENABLE_SCHEDULED_JOBS") != "true":
        logger.info("[SchedulerService] Background scheduler is disabled. Set ENABLE_SCHEDULED_JOBS=true to enable.")
        return

    scheduler = BackgroundScheduler()
    # Runs every Monday at 9:00 AM
    scheduler.add_job(send_weekly_digests_job, 'cron', day_of_week='mon', hour=9, minute=0)
    scheduler.start()
    logger.info("[SchedulerService] Background scheduler started! Weekly digests job queued for Mondays at 9:00 AM.")
