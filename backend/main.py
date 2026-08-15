import os
import logging
from dotenv import load_dotenv

load_dotenv()
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("main")
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from models.database import create_tables
from services.rag_service import seed_job_postings_if_empty

from routers import resume, interview, auth, conversational_router, quiz, jobs, admin
import models.quiz_models

app = FastAPI(
    title="AI Resume Screener API",
    description="Upload your resume and get AI-powered feedback",
    version="1.0.0",
    debug=True
)

# Allow React frontend to access backend
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=[
        "Content-Type",
        "Authorization",
        "Accept",
        "Origin",
        "X-Requested-With",
    ],
    expose_headers=["Content-Disposition"],
    max_age=600,
)

# Register routers
app.include_router(resume.router)
app.include_router(interview.router)
app.include_router(auth.router)
app.include_router(conversational_router.router)
app.include_router(quiz.router)
app.include_router(jobs.router)
app.include_router(admin.router)


@app.on_event("startup")
async def startup():
    pid = os.getpid()
    try:
        from services.llm_service import _executor
        max_workers = getattr(_executor, "_max_workers", 16)
        active_threads = len(_executor._threads) if hasattr(_executor, "_threads") else 0
        q_size = _executor._work_queue.qsize() if hasattr(_executor, "_work_queue") else 0
        logger.info(f"[STARTUP] Process PID: {pid} | ThreadPoolExecutor max_workers={max_workers} | active_threads={active_threads} | queue_size={q_size}")
        print(f"\n==================================================================")
        print(f"[STARTUP] Backend Worker Process PID: {pid}")
        print(f"[STARTUP] ThreadPoolExecutor Config: max_workers={max_workers} | active_threads={active_threads} | queue_size={q_size}")
        print(f"==================================================================\n")
    except Exception as e:
        logger.warning(f"[STARTUP] Process PID: {pid} (Could not inspect executor: {e})")

    create_tables()
    logger.info("Database tables created!")
    try:
        seed_job_postings_if_empty()
    except Exception as e:
        logger.error("Failed to seed job postings: %s", e)
        
    try:
        from services.scheduler_service import start_scheduler
        start_scheduler()
    except Exception as e:
        logger.error("Failed to start scheduler: %s", e)


@app.get("/")
async def root():
    return {
        "message": "AI Resume Screener API is running!"
    }


@app.get("/health")
async def health():
    return {
        "status": "healthy"
    }