<<<<<<< Updated upstream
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
=======
# AI Resume Screener & Interview Preparation Platform

> An AI-powered career preparation platform that scores resumes against job descriptions, performs deep ATS parseability and content quality audits, conducts conversational mock interviews with voice and RAG, generates technical quizzes, and matches candidates to relevant jobs.

<!-- ADD LIVE DEMO LINK -->

<!-- ADD SCREENSHOT -->

---

## Features

- **Resume Analysis & Scoring**: Upload PDF resumes (up to 5 MB) to calculate a target job fit score (0–100), extract matched skills, pinpoint missing skills, and flag grounded mistakes (grammar, phrasing, missing metrics) validated against verbatim resume text.
- **ATS Parseability & Deep Content Audit**: Dual-layer verification assessing layout structure (multi-column detection, font/encoding issues, section headers, contact info) and deep writing impact (active voice, quantifiable metrics, bullet point quality).
- **ATS Resume Rewrite & Tailoring**: Automatically rewrite resumes into clean, single-column ATS-friendly structures addressing flagged errors, or tailor content specifically to a job posting without hallucinating experience. Export directly to PDF.
- **Conversational AI Mock Interviews**: Interactive technical and behavioural mock interviews powered by Retrieval-Augmented Generation (RAG). The AI interviewer adapts dynamically—probing vague answers, pivoting topics, and providing granular evaluation alongside cohort percentile rankings.
- **DSA & Reasoning Coding Quizzes**: Timed interactive coding and multiple-choice quizzes with an in-browser Monaco code editor, automated grading, and a global leaderboard with masked user emails.
- **Semantic Job Recommendations**: Matches candidate resume vector embeddings against job descriptions stored in ChromaDB vector storage.
- **User Authentication & History**: Secure JWT authentication, password strength validation, version-tracked resume uploads, and session comparison.
- **Weekly Progress Digests**: Configurable scheduled email notifications reporting weekly practice streaks, score trends, and technical interview challenges.

---

## Tech Stack

### Backend
- **Framework**: [FastAPI](https://fastapi.tiangolo.com/) (Python 3.11)
- **LLM Integration**: [OpenAI Python SDK](https://github.com/openai/openai-python) configured with [OpenRouter](https://openrouter.ai/) (`MODEL` defined in `services/llm_service.py`)
- **Vector Database (RAG)**: [ChromaDB](https://www.trychroma.com/) with Sentence Transformers (`all-MiniLM-L6-v2`)
- **PDF Processing & Generation**: [PyMuPDF (fitz)](https://pymupdf.readthedocs.io/) for text extraction; [ReportLab](https://www.reportlab.com/) for ATS PDF generation
- **Database & ORM**: [SQLAlchemy](https://www.sqlalchemy.org/) with SQLite (default) and PostgreSQL support
- **Migrations**: [Alembic](https://alembic.sqlalchemy.org/)
- **Security & Rate Limiting**: [Passlib (pbkdf2_sha256)](https://passlib.readthedocs.io/), [python-jose (JWT)](https://python-jose.readthedocs.io/), [SlowAPI](https://github.com/laurents/slowapi)
- **Background Tasks & Scheduling**: [APScheduler](https://apscheduler.readthedocs.io/)

### Frontend
- **Framework**: [React 19](https://react.dev/) with [Vite](https://vitejs.dev/)
- **Styling**: [TailwindCSS](https://tailwindcss.com/)
- **Code Editor**: [@monaco-editor/react](https://github.com/suren-atoyan/monaco-react)
- **Icons & Visuals**: [Lucide React](https://lucide.dev/), [Recharts](https://recharts.org/)
- **HTTP Client**: [Axios](https://axios-http.com/)

---

## Architecture Flow

```mermaid
flowchart TD
    A[Candidate Uploads PDF Resume] --> B[PDF Parser / PyMuPDF]
    B --> C[ATS Parseability & Text Extraction]
    C --> D[OpenRouter LLM Scoring & Content Audit]
    D --> E[(Database: SQLite / PostgreSQL)]
    C --> F[ChromaDB Vector Store]
    E --> G[Resume History & ATS PDF Generator]
    F --> H[Conversational RAG Interview]
    F --> I[Semantic Job Matching]
    E --> J[DSA & Reasoning Quizzes]
    E --> K[Weekly Digest Scheduler]
```

<!-- ADD SCREENSHOT -->

---

## Getting Started

### Prerequisites
- [Git](https://git-scm.com/)
- [Python 3.11+](https://www.python.org/)
- [Node.js 20+](https://nodejs.org/) and npm
- An [OpenRouter API Key](https://openrouter.ai/keys)
- *(Optional)* [Docker](https://www.docker.com/) and Docker Compose

---

### Option A: Running with Docker Compose (Recommended)

1. **Clone the repository**:
   ```bash
   git clone https://github.com/your-username/ai-resume-screener.git
   cd ai-resume-screener
   ```

2. **Configure environment variables**:
   Create `backend/.env` from `backend/.env.example`:
   ```bash
   cp backend/.env.example backend/.env
   ```
   Add your `OPENROUTER_API_KEY` and set a secure `SECRET_KEY` inside `backend/.env`.

   Create `frontend/.env` from `frontend/.env.example`:
   ```bash
   cp frontend/.env.example frontend/.env
   ```

3. **Build and start containers**:
   ```bash
   docker compose up --build
   ```
   - Frontend will be available at: `http://localhost:5173`
   - Backend API will be available at: `http://localhost:8000`
   - PostgreSQL runs on port `5432`

---

### Option B: Local Setup Without Docker

#### 1. Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```

3. Install backend dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. Configure environment file:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and fill in:
   - `OPENROUTER_API_KEY=your_openrouter_api_key`
   - `SECRET_KEY=your_secure_random_key`

5. Run database migrations:
   ```bash
   alembic upgrade head
   ```

6. Start the backend development server:
   ```bash
   uvicorn main:app --reload --port 8000
   ```

#### 2. Frontend Setup

1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Configure environment file:
   ```bash
   cp .env.example .env
   ```

3. Install dependencies:
   ```bash
   npm install
   ```

4. Start the Vite development server:
   ```bash
   npm run dev
   ```
   Access the web app at `http://localhost:5173`.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `OPENROUTER_API_KEY` | **Yes** | — | API key for OpenRouter LLM inference calls |
| `DATABASE_URL` | No | `sqlite:///./resumedb.db` | SQLAlchemy connection string (`sqlite:///...` or `postgresql://...`) |
| `SECRET_KEY` | **Yes** | — | Cryptographic secret for signing JWT access tokens |
| `ALGORITHM` | No | `HS256` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `240` | JWT token lifetime in minutes |
| `ALLOWED_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173` | Comma-delimited list of allowed CORS origins |
| `ENABLE_SCHEDULED_JOBS` | No | `false` | Set to `true` to enable APScheduler weekly email digests |
| `SMTP_HOST` | No | `localhost` | SMTP mail server hostname |
| `SMTP_PORT` | No | `1025` | SMTP port (e.g. `587` for STARTTLS) |
| `SMTP_USER` | No | `""` | SMTP authentication username |
| `SMTP_PASSWORD` | No | `""` | SMTP authentication password |
| `SMTP_FROM_EMAIL` | No | `noreply@screener.ai` | Sender email address for automated emails |
| `MEASURE_LLM` | No | `false` | Set to `true` to measure and log token latency diagnostics |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | No | `http://localhost:8000` | Base URL of the backend FastAPI service |

---

## Running Tests

Install development dependencies:
```bash
pip install -r backend/requirements-dev.txt
```

Run the backend test suite:
```bash
pytest backend/tests -q
```

Run frontend linting and production build:
```bash
cd frontend
npm run lint
npm run build
```

---

## Project Structure

```
ai-resume-screener/
├── .github/
│   └── workflows/
│       └── ci.yml                 # GitHub Actions CI workflow (Backend & Frontend)
├── backend/
│   ├── alembic/                   # Alembic database migrations
│   │   ├── versions/              # Migration revision scripts
│   │   ├── env.py                 # Alembic environment runner
│   │   └── script.py.mako         # Migration script template
│   ├── models/
│   │   ├── database.py            # SQLAlchemy core models & engine configuration
│   │   ├── quiz_models.py         # Quiz & attempt database models
│   │   └── schemas.py             # Pydantic validation schemas
│   ├── routers/
│   │   ├── admin.py               # Administrative endpoints
│   │   ├── auth.py                # Authentication, registration & user profile
│   │   ├── conversational_router.py # Live conversational interview session router
│   │   ├── interview.py           # Static interview preparation & scoring
│   │   ├── jobs.py                # Semantic job recommendation endpoints
│   │   ├── quiz.py                # DSA & reasoning quiz endpoints and leaderboard
│   │   └── resume.py              # Resume upload, ATS audit, scoring & tailoring
│   ├── services/
│   │   ├── conversational_interview.py # Conversational LLM interviewer logic
│   │   ├── email_service.py       # SMTP email dispatcher
│   │   ├── llm_service.py         # OpenRouter API client, prompt engineering, scoring
│   │   ├── pdf_parser.py          # PyMuPDF text cleaner and PDF validator
│   │   ├── quiz_generator.py      # LLM question generator and DSA evaluator
│   │   ├── rag_service.py         # ChromaDB chunking, indexing & retrieval
│   │   ├── resume_pdf_generator.py# ReportLab ATS PDF generation
│   │   └── scheduler_service.py   # APScheduler weekly performance digest
│   ├── tests/                     # Pytest suite
│   │   ├── conftest.py            # TestClient fixtures, env setup & mock helpers
│   │   ├── test_auth.py           # Authentication and token verification tests
│   │   ├── test_leaderboard.py    # Leaderboard email masking tests
│   │   ├── test_ownership.py      # Multi-tenant session isolation tests
│   │   └── test_pdf_parser.py     # Resume cleaner & PDF validator tests
│   ├── alembic.ini                # Alembic configuration file
│   ├── Dockerfile                 # Backend container definition
│   ├── limiter.py                 # SlowAPI rate limiter instance
│   ├── main.py                    # FastAPI application entrypoint
│   ├── requirements.txt           # Production dependencies
│   └── requirements-dev.txt       # Development & test dependencies
├── frontend/
│   ├── src/
│   │   ├── api/                   # Axios client instance
│   │   ├── components/            # Reusable UI components & dialogs
│   │   ├── pages/                 # React view pages (Dashboard, Upload, Interview, etc.)
│   │   └── App.jsx                # Root application component & routes
│   ├── Dockerfile                 # Frontend multi-stage container (Nginx)
│   ├── nginx.conf                 # Nginx reverse proxy configuration
│   └── package.json               # Frontend dependencies & scripts
├── docker-compose.yml             # Multi-container orchestration (App, DB, Frontend)
└── README.md                      # Project documentation
```

---

## Security Notes

- **Authentication & Password Security**: Passwords are securely hashed using `pbkdf2_sha256`. Registration requires a minimum of 8 characters with both letters and digits. JWT tokens are verified on protected routes with expiration enforcement.
- **Multi-Tenant Session Isolation**: All resume scoring, ATS audits, and mock interview endpoints verify that the requesting user owns the underlying `ResumeSession` (`HTTP 404` returned otherwise).
- **Rate Limiting**: Critical endpoints are throttled using SlowAPI to prevent abuse and brute force attacks (e.g. `5/minute` on registration, `10/minute` on login, and `10/hour` on resume upload and scoring).
- **Upload Restrictions**: Uploaded resumes are strictly limited to `5 MB` and must contain valid `%PDF-` binary file headers. Password-protected PDFs are rejected gracefully.
- **CORS Configuration**: Allowed origins are restricted using `ALLOWED_ORIGINS` to prevent unauthorized cross-origin requests.
- **Public Data Privacy**: Email addresses on public endpoints (such as the Quiz Leaderboard) are systematically masked (e.g., `jo***@domain.com`).

---

## Known Limitations and Roadmap

- **Free OpenRouter Model Limits**: The default model (`openrouter/free`) is subject to upstream provider availability and daily usage rate limits. For high-volume production use, configure a dedicated paid model in `services/llm_service.py`.
- **LLM-Graded Code Quizzes**: Code submissions for DSA quizzes are evaluated via LLM prompt analysis rather than a sandboxed code execution environment (e.g., Judge0 or Docker-in-Docker execution).
- **File Format Support**: Only PDF documents are currently supported for resume uploads. Support for `.docx` and `.txt` files is planned for a future release.

<!-- ADD SCREENSHOT -->

---

## License

<!-- ADD LICENSE HERE (e.g. MIT License) -->
>>>>>>> Stashed changes
