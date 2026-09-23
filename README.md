# AI Resume Screener

An AI-powered career platform that scores your resume against a job description, rewrites it to beat ATS filters, runs a proctored mock interview, and quizzes you on the skills you're missing — all in one app.

Built with a **FastAPI + LLM (Anthropic/OpenRouter) + ChromaDB** backend and a **React + Vite** frontend.

---

## ✨ Features

### 📄 Resume Scoring & ATS Optimization
- **Upload & Score** — Upload a resume PDF plus a target job title/description; get an AI-generated fit score, strengths, gaps, and missing skills.
- **ATS Parseability Check** — Detects formatting issues (tables, columns, images, fonts) that break real Applicant Tracking Systems.
- **ATS Rewrite & Download** — Automatically rewrites the resume into an ATS-safe format and generates a downloadable, styled PDF.
- **Tailor for a Specific JD** — Re-tailors an existing resume to a new job description on demand and lets you download the tailored version.
- **Resume Diff & History** — Compare two resume versions/sessions side by side and track scoring history over time.
- **Percentile Ranking** — See how your resume score stacks up against other users' sessions.

### 🎯 Job Matching
- Retrieval-augmented matching (via ChromaDB embeddings) recommends relevant job postings based on the resume's content.

### 🎤 Mock Interviews
- **AI-Generated Interview Questions** — Tailored to the resume and target role.
- **Conversational Interview Mode** — A back-and-forth, chat-style interview that adapts follow-up questions based on your previous answers.
- **Camera/Mic Proctoring Gate** — Before an interview starts, the app verifies camera, microphone, and face visibility (using `face-api.js`) to simulate a real proctored interview environment.
- **Answer Feedback & Scoring** — Each answer is evaluated by the LLM with actionable feedback.
- **Session Summary & Percentile** — A full end-of-interview report plus how you rank against other candidates.

### 🧠 Skill Quizzes
- Auto-generated quizzes based on a subject/skill (or the gaps found in your resume).
- Detailed per-question and batch answer submission with instant scoring.
- **Leaderboard** and **personal stats** to track quiz performance over time.

### 👤 Accounts & Admin
- JWT-based **authentication** (register/login) with user preferences.
- **Admin dashboard** with aggregated analytics: total users, uploads, interviews, average scores, top missing skills, and score distribution.
- **Scheduled weekly email digests** (via APScheduler) summarizing user progress, plus welcome emails on signup.

---

## 🏗️ Tech Stack

**Backend**
- FastAPI, SQLAlchemy (PostgreSQL/SQLite), Pydantic
- Anthropic Claude / OpenAI (via `anthropic`, `openai`, `langchain`) for scoring, question generation, and evaluation
- ChromaDB + `sentence-transformers` for RAG-based job matching
- PyMuPDF / pypdf for resume parsing, ReportLab for generated PDFs
- APScheduler for background jobs, `passlib` + `python-jose` for auth

**Frontend**
- React 19 + Vite, React Router
- Tailwind CSS
- Recharts for analytics/score visualizations
- `face-api.js` for webcam face-detection during interview proctoring
- Axios for API calls

---

## 📁 Project Structure

```
Ai-Resume-Screener/
├── backend/
│   ├── main.py                  # FastAPI app entrypoint
│   ├── models/                  # SQLAlchemy models & Pydantic schemas
│   ├── routers/                 # API route modules
│   │   ├── auth.py               # register/login/preferences
│   │   ├── resume.py             # upload, score, ATS check, tailor, diff, history
│   │   ├── interview.py          # structured interview flow
│   │   ├── conversational_router.py  # chat-style adaptive interview
│   │   ├── jobs.py                # job posting recommendations
│   │   ├── quiz.py                # quiz generation, submission, leaderboard
│   │   └── admin.py               # analytics dashboard
│   └── services/                 # LLM calls, RAG, PDF parsing/generation,
│                                  # scheduler, email
└── frontend/
    └── src/
        ├── pages/                 # Home, Upload, Dashboard, Interview,
        │                          # Quiz, Leaderboard, History, Admin, Settings
        └── components/            # FileDropzone, CameraGate, ATS results,
                                    # quiz & resume-tailoring UI
```

---

## 🚀 Getting Started

### Backend
```bash
cd backend
pip install -r requirements.txt
# create a .env with your DB URL, LLM API keys, JWT secret, etc.
uvicorn main:app --reload
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

The frontend expects the backend API running (CORS is open by default for local development).

---

## 🔑 Environment Variables

The backend expects a `.env` file (loaded via `python-dotenv`) with values such as:

```
DATABASE_URL=...
ANTHROPIC_API_KEY=...        # and/or OPENAI/OpenRouter key
JWT_SECRET_KEY=...
ENABLE_SCHEDULED_JOBS=true   # optional, enables weekly email digest cron
SMTP_* / EMAIL settings      # for welcome & weekly digest emails
```

---

## 📌 Notes

- `docker-compose.yml` and Dockerfiles are included for containerized setup.
- Admin-only analytics are gated by an `is_admin` flag on the `User` model.
