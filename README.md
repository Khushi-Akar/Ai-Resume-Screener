# AI Resume Screener & Interview Preparation Platform

An AI-powered career preparation platform. It scores a resume against a job, audits ATS parseability and writing quality, rewrites or tailors the resume, runs conversational mock interviews, generates quizzes, and recommends matching jobs.


---

## Features

- **Resume analysis and scoring**: upload a PDF resume (max 5 MB) with a target job title and optional job description. You get a fit score (0-100), matched skills, missing skills, and mistakes (grammar, phrasing, missing metrics) checked against the resume's own text.
- **ATS parseability check**: detects layout problems such as multiple columns, fonts or encoding issues, missing section headers and missing contact details, plus a content-quality audit (active voice, quantified results, bullet quality).
- **ATS rewrite and tailoring**: rewrites the resume into a clean single-column format, or tailors it to a specific job description. Both can be downloaded as a PDF.
- **Conversational mock interviews**: a chat-style interviewer that adapts follow-up questions to your answers, with optional voice input, answer feedback, a session summary and a percentile ranking.
- **Camera and microphone gate**: before an interview starts, the app checks camera, microphone and face visibility using `face-api.js`.
- **Quizzes**: auto-generated DSA and reasoning quizzes (by subject or based on your skill gaps), batch submission, personal stats and a leaderboard with masked emails.
- **Job recommendations**: matches your resume against job postings stored as embeddings in ChromaDB.
- **Accounts and history**: JWT login, password strength rules, resume history, side-by-side session comparison and percentile ranking.
- **Admin dashboard**: aggregated analytics, available to users with the `is_admin` flag.
- **Weekly email digest**: optional scheduled progress emails (APScheduler) and a welcome email on signup.

---

## Tech Stack

**Backend**
- [FastAPI](https://fastapi.tiangolo.com/) on Python 3.11
- LLM calls through the [OpenAI Python SDK](https://github.com/openai/openai-python) pointed at [OpenRouter](https://openrouter.ai/) (the model is set by `MODEL` in `backend/services/llm_service.py`)
- [ChromaDB](https://www.trychroma.com/) with Sentence Transformers (`all-MiniLM-L6-v2`) for retrieval and job matching
- PyMuPDF and pypdf for PDF reading, ReportLab for PDF generation
- SQLAlchemy with SQLite (default) or PostgreSQL, and Alembic migrations
- Passlib (`pbkdf2_sha256`), python-jose (JWT) and SlowAPI (rate limiting)
- APScheduler for background jobs

**Frontend**
- React 19, Vite and React Router
- Tailwind CSS
- Recharts for charts, Lucide React for icons, `react-markdown` for formatted feedback
- `@vladmandic/face-api` for the camera check
- Axios for API calls

---

## Architecture

```mermaid
flowchart TD
    A[Upload PDF resume] --> B[PDF parser - PyMuPDF]
    B --> C[ATS check and text extraction]
    C --> D[OpenRouter LLM scoring and content audit]
    D --> E[(SQLite / PostgreSQL)]
    C --> F[(ChromaDB vector store)]
    E --> G[Resume history and ATS PDF generator]
    F --> H[Conversational interview]
    F --> I[Job recommendations]
    E --> J[Quizzes and leaderboard]
    E --> K[Weekly digest scheduler]
```

---

## Project Structure

```
Ai-Resume-Screener/
├── .github/
│   └── workflows/
│       └── ci.yml                    # CI: backend tests, frontend lint and build
├── backend/
│   ├── alembic/                      # database migrations
│   │   ├── versions/
│   │   ├── env.py
│   │   └── script.py.mako
│   ├── models/
│   │   ├── database.py               # SQLAlchemy models and engine
│   │   ├── quiz_models.py            # quiz tables
│   │   └── schemas.py                # Pydantic schemas
│   ├── routers/
│   │   ├── admin.py                  # admin analytics
│   │   ├── auth.py                   # register, login, profile, preferences
│   │   ├── conversational_router.py  # chat-style interview
│   │   ├── interview.py              # question-based interview and scoring
│   │   ├── jobs.py                   # job recommendations
│   │   ├── quiz.py                   # quizzes and leaderboard
│   │   └── resume.py                 # upload, scoring, ATS, tailoring, history
│   ├── services/
│   │   ├── conversational_interview.py
│   │   ├── email_service.py          # SMTP emails
│   │   ├── llm_service.py            # OpenRouter client and prompts
│   │   ├── pdf_parser.py             # PDF validation and text cleaning
│   │   ├── quiz_generator.py         # quiz generation and evaluation
│   │   ├── rag_service.py            # ChromaDB indexing and retrieval
│   │   ├── resume_pdf_generator.py   # ATS PDF output
│   │   └── scheduler_service.py      # weekly digest job
│   ├── tests/
│   │   ├── conftest.py
│   │   ├── test_auth.py
│   │   ├── test_leaderboard.py
│   │   ├── test_ownership.py
│   │   └── test_pdf_parser.py
│   ├── alembic.ini
│   ├── Dockerfile
│   ├── limiter.py                    # SlowAPI limiter instance
│   ├── main.py                       # FastAPI entrypoint
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   └── start_backend.bat             # Windows helper to start the API
├── frontend/
│   ├── public/                       # static files and face-api model weights
│   ├── src/
│   │   ├── api/                      # Axios client
│   │   ├── components/               # shared UI (quiz/ and tailor/ subfolders)
│   │   ├── context/                  # draft resume context
│   │   ├── hooks/
│   │   ├── pages/                    # Home, Upload, Dashboard, Interview, Quiz, ...
│   │   └── App.jsx                   # routes
│   ├── Dockerfile                    # build with Node, serve with Nginx
│   ├── nginx.conf                    # serves the built single-page app
│   └── package.json
├── docker-compose.yml                # PostgreSQL, backend, frontend
└── README.md
```

---

## Getting Started

### Prerequisites
- Git
- Python 3.11
- Node.js 20 and npm
- An [OpenRouter API key](https://openrouter.ai/keys)
- Optional: Docker with Docker Compose

### Option A: Docker Compose

```bash
git clone https://github.com/Khushi-Akar/Ai-Resume-Screener.git
cd Ai-Resume-Screener
cp backend/.env.example backend/.env
```

Edit `backend/.env` and set `OPENROUTER_API_KEY` and a long random `SECRET_KEY`. The database URL is supplied by `docker-compose.yml`, so you do not need to set it.

```bash
docker compose up --build
```

- Frontend: http://localhost:5173
- Backend API and docs: http://localhost:8000 and http://localhost:8000/docs

`VITE_API_BASE_URL` is baked into the frontend at build time. To use a different backend address, set it in your shell or in a root-level `.env` before building, for example `VITE_API_BASE_URL=https://api.example.com`. If you serve the frontend from another origin, add that origin to `ALLOWED_ORIGINS` in `backend/.env`.

### Option B: Run locally

**Backend**

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate      macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then fill in OPENROUTER_API_KEY and SECRET_KEY
uvicorn main:app --reload --port 8000
```

Tables are created automatically on startup. To use Alembic instead, run `alembic upgrade head` from the `backend` folder. On Windows you can also double-click `backend/start_backend.bat` after creating the virtual environment.

**Frontend**

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:5173.

The first backend start downloads the embedding model, so it takes longer than later starts.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `OPENROUTER_API_KEY` | Yes | none | OpenRouter API key |
| `SECRET_KEY` | Yes | none | Secret used to sign JWTs |
| `DATABASE_URL` | No | `sqlite:///./resumedb.db` | SQLAlchemy URL (SQLite or PostgreSQL) |
| `ALGORITHM` | No | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `240` | Token lifetime in minutes |
| `ALLOWED_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated CORS origins |
| `ENABLE_SCHEDULED_JOBS` | No | off | Set to `true` to enable the weekly digest |
| `SMTP_HOST` | No | `localhost` | SMTP server |
| `SMTP_PORT` | No | `1025` | SMTP port (use `587` for STARTTLS) |
| `SMTP_USER` | No | empty | SMTP username |
| `SMTP_PASSWORD` | No | empty | SMTP password |
| `SMTP_FROM_EMAIL` | No | `noreply@screener.ai` | Sender address |
| `MEASURE_LLM` | No | off | Set to `true` to log LLM token usage and latency |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | No | `http://127.0.0.1:8000` | Base URL of the backend |

---

## API Overview

All routes are under `/api`. Interactive docs are at `/docs` and a health check is at `/health`.

| Prefix | Purpose |
| :--- | :--- |
| `/api/auth` | register, login, current user, preferences |
| `/api/resume` | upload and score, sessions, history, diff, percentile, ATS PDF download, tailor for a job description |
| `/api/interview` | prepare questions, submit answers, session summary, percentile |
| `/api/conversation` | start, respond, history and evaluate for the chat-style interview |
| `/api/quiz` | generate, submit, subject quizzes, session results, leaderboard, my stats |
| `/api/jobs` | recommendations and admin job upload |
| `/api/admin` | analytics (admin only) |

---

## Running Tests

```bash
pip install -r backend/requirements.txt -r backend/requirements-dev.txt
pytest backend/tests -q
```

```bash
cd frontend
npm run lint
npm run build
```

The same checks run on every push through GitHub Actions (`.github/workflows/ci.yml`).

---

## Security Notes

- Passwords are hashed with `pbkdf2_sha256`. Registration requires at least 8 characters with letters and digits.
- Protected routes verify the JWT and its expiry. Resume, ATS, interview and quiz session endpoints check that the session belongs to the requesting user.
- Rate limits (SlowAPI): registration `5/minute`, login `10/minute`, resume upload and scoring `10/hour`, quiz generation `20/hour`.
- Uploads are limited to 5 MB and must start with a valid `%PDF-` header. Password-protected PDFs are rejected.
- CORS is limited to the origins in `ALLOWED_ORIGINS`.
- Emails on public pages such as the leaderboard are masked.
- The camera check requires HTTPS when the app is deployed (browsers only allow camera access on secure origins, except `localhost`).

---

## Known Limitations

- The default model (`openrouter/free`) depends on upstream availability and limits. Set a paid model in `backend/services/llm_service.py` for heavier use.
- Coding answers in quizzes are graded by an LLM, not by running the code in a sandbox.
- Only PDF resumes are supported.
- The backend image is large because it includes PyTorch (a dependency of Sentence Transformers), so plan for at least 2 GB of RAM.
- Run a single backend worker. Several workers would each start the scheduler and send duplicate digest emails.

---

## License

See the `LICENSE` file in this repository.
