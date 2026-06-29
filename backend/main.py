from dotenv import load_dotenv
try:
    from openai import OpenAI
except Exception:
    OpenAI = None

load_dotenv()
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from models.database import create_tables

from routers import resume, interview, auth, conversational_router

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
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(resume.router)
app.include_router(interview.router)
app.include_router(auth.router)
app.include_router(conversational_router.router)


@app.on_event("startup")
async def startup():
    create_tables()
    print("Database tables created!")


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