# AI Resume Screener — Frontend

React + Vite single-page web application for the AI Resume Screener platform, providing ATS parseability checks, JD-based resume tailoring, conversational mock interviews, subject quizzes, resume version history, and admin analytics.

## Setup & Commands

```bash
npm install
npm run dev
npm run lint
npm run build
```

- `npm install` — Install frontend dependencies.
- `npm run dev` — Start the Vite development server.
- `npm run lint` — Run ESLint across the frontend source files.
- `npm run build` — Build the production bundle into `dist/`.

## Environment Variables

Copy `.env.example` to `.env` and configure the backend API URL as needed:

- `VITE_API_BASE_URL` — Base URL of the FastAPI backend (default in `.env.example`: `http://127.0.0.1:8000`).
