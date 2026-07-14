"""
One-off helper: drops the resume_sessions table so it can be
recreated with the new job_title column on next server start.

Run this from the backend/ folder with your venv active:
    python drop_resume_sessions.py
"""

import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError("DATABASE_URL not found in .env")

engine = create_engine(DATABASE_URL)

with engine.connect() as conn:
    conn.execute(text("DROP TABLE IF EXISTS resume_sessions;"))
    conn.commit()

print("Dropped resume_sessions table. Restart your backend (uvicorn main:app --reload) to recreate it with job_title included.")
