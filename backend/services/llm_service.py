import json
import os

from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()

API_KEY = os.getenv("OPENROUTER_API_KEY")

if not API_KEY:
    raise ValueError("OPENROUTER_API_KEY not found in .env")

client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=API_KEY,
)

# Working OpenRouter model
MODEL = "openrouter/free"


def _clean_json_response(text: str):
    text = text.strip()
    text = text.replace("```json", "")
    text = text.replace("```", "")
    text = text.strip()
    return json.loads(text)


def _job_context_block(job_title: str, job_description: str) -> str:
    """
    Builds the "what role is this for" block used in prompts.
    If a real JD was pasted, use it (most specific signal).
    Otherwise fall back to just the job title so the LLM scores
    against typical expectations for that role.
    """
    job_description = (job_description or "").strip()
    job_title = (job_title or "").strip()

    if job_description:
        return f"""JOB TITLE:
{job_title}

JOB DESCRIPTION:
{job_description}"""

    return f"""JOB TITLE:
{job_title}

JOB DESCRIPTION:
No job description was provided. Evaluate the resume against the
general, typical responsibilities, skills, and expectations for a
"{job_title}" role at a mainstream tech company. Infer a reasonable
set of required and nice-to-have skills for this role yourself
before scoring."""


# =====================================================
# Resume Scoring
# =====================================================
def score_resume(resume_text: str, job_title: str, job_description: str = "") -> dict:

    job_context = _job_context_block(job_title, job_description)

    prompt = f"""
You are an expert ATS (Applicant Tracking System) and career coach.

Analyze the resume against the target role below. If a full job description
is given, prioritize its specific requirements. If only a job title is given,
use your knowledge of what that role typically requires.

RULES:
- fit_score must be between 0 and 100
- matched_skills must contain at least 3 items
- missing_skills must contain at least 3 items
- recommendations must contain at least 4 items
- mistakes must contain at least 2 items highlighting specific spelling/grammar errors, layout formatting issues, missing links, lack of quantified achievements, generic descriptions, or bad styling choices present in the candidate's resume.
- Return ONLY valid JSON
- No markdown
- No explanations

Return exactly:

{{
  "fit_score": 75,
  "matched_skills": [
    "Python",
    "SQL",
    "Machine Learning"
  ],
  "missing_skills": [
    "AWS",
    "Docker",
    "Spark"
  ],
  "summary": "Candidate matches many requirements but lacks some cloud skills.",
  "recommendations": [
    "Add AWS projects",
    "Add deployment experience",
    "Quantify achievements",
    "Highlight ML projects"
  ],
  "mistakes": [
    "Spelling error: 'develepor' under Experience section",
    "Content: Project details lack quantified results or business impact metrics",
    "Formatting: Date ranges use inconsistent styles (e.g. 2021-2023 vs Jun 2023 - Present)"
  ]
}}

RESUME:
{resume_text}

{job_context}
"""

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.2,
            timeout=25.0,
        )

        content = response.choices[0].message.content

        print("\n===== RESUME SCORE RAW =====")
        print(content)
        print("============================\n")

        result = _clean_json_response(content)

        result.setdefault("fit_score", 0)
        result.setdefault("matched_skills", [])
        result.setdefault("missing_skills", [])
        result.setdefault("summary", "")
        result.setdefault("recommendations", [])
        result.setdefault("mistakes", [])

        return result

    except Exception as e:
        print("RESUME SCORING ERROR:", e)

        return {
            "fit_score": 0,
            "matched_skills": [],
            "missing_skills": [],
            "summary": str(e),
            "recommendations": [
                "Check OpenRouter API key",
                "Check model name",
                "Verify resume extraction",
                "Try again"
            ],
            "mistakes": [
                "Failed to run resume critiquing service."
            ]
        }


# =====================================================
# Interview Questions
# =====================================================
def generate_interview_questions(
    resume_text: str,
    job_title: str,
    job_description: str = "",
    num_questions: int = 8
):

    job_context = _job_context_block(job_title, job_description)

    prompt = f"""
You are an expert technical interviewer.

Generate exactly {num_questions} interview questions for the target role below.
If a full job description is given, base questions on its specific requirements.
If only a job title is given, base questions on the typical skills and
responsibilities expected for that role.

Return ONLY valid JSON.

Return a JSON ARRAY.

Example:

[
  {{
    "question_text": "Explain supervised learning.",
    "category": "technical",
    "difficulty": "easy"
  }},
  {{
    "question_text": "Describe a difficult project you completed.",
    "category": "behavioural",
    "difficulty": "medium"
  }}
]

Rules:
- question_text must NEVER be empty
- category must be technical, behavioural, or role-specific
- difficulty must be easy, medium, or hard
- Do NOT include ids
- Do NOT include markdown
- Output ONLY JSON

RESUME:
{resume_text[:2000]}

{job_context[:1700]}
"""

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.5,
            timeout=25.0,
        )

        content = response.choices[0].message.content

        print("\n===== QUESTIONS RAW =====")
        print(content)
        print("=========================\n")

        questions = _clean_json_response(content)

        valid_questions = []

        for q in questions:

            question_text = q.get("question_text", "").strip()

            if question_text:
                valid_questions.append(
                    {
                        "question_text": question_text,
                        "category": q.get("category", "technical"),
                        "difficulty": q.get("difficulty", "medium"),
                    }
                )

        if len(valid_questions) > 0:
            return valid_questions

        raise Exception("No valid questions returned")

    except Exception as e:

        print("QUESTION GENERATION ERROR:", e)

        return [
            {
                "question_text": "Tell me about yourself.",
                "category": "behavioural",
                "difficulty": "easy",
            },
            {
                "question_text": "Explain a machine learning project you worked on.",
                "category": "technical",
                "difficulty": "medium",
            },
            {
                "question_text": "What is overfitting and how can you prevent it?",
                "category": "technical",
                "difficulty": "medium",
            },
            {
                "question_text": "Explain the difference between supervised and unsupervised learning.",
                "category": "technical",
                "difficulty": "easy",
            }
        ]


# =====================================================
# Answer Evaluation
# =====================================================
def evaluate_answer(
    question: str,
    answer: str,
    job_context: str
):

    prompt = f"""
Evaluate the candidate answer.

Return ONLY JSON.

{{
  "answer_score": 8,
  "feedback": "Good answer with strong technical explanation.",
  "strengths": [
    "Clear communication",
    "Good technical depth"
  ],
  "improvements": [
    "Add more examples",
    "Quantify results"
  ]
}}

QUESTION:
{question}

ANSWER:
{answer}

JOB CONTEXT:
{job_context}
"""

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.3,
            timeout=25.0,
        )

        content = response.choices[0].message.content

        print("\n===== ANSWER FEEDBACK RAW =====")
        print(content)
        print("===============================\n")

        result = _clean_json_response(content)

        result.setdefault("answer_score", 0)
        result.setdefault("feedback", "")
        result.setdefault("strengths", [])
        result.setdefault("improvements", [])

        return result

    except Exception as e:

        print("ANSWER EVALUATION ERROR:", e)

        return {
            "answer_score": 0,
            "feedback": "Could not evaluate answer.",
            "strengths": [],
            "improvements": ["Try submitting again"]
        }


def generate_conversational_next_question(
    resume_text: str,
    job_description: str,
    history: list,  # [{"question": "...", "answer": "...", "score": 8}]
    max_questions: int = 5
) -> dict:
    """
    Decides whether to end the interview or ask a contextual follow-up question.
    """
    if len(history) >= max_questions:
        return {"done": True, "next_question": None}

    prompt = f"""
You are an expert technical interviewer conducting a conversational interview.
Your goal is to evaluate the candidate's skills for the job description based on their resume.

Look at the interview history so far (questions asked and candidate answers).
Decide whether you have sufficient signal to evaluate the candidate, OR if you should ask another question.
We limit the interview to maximum {max_questions} questions. History length is currently {len(history)}.

Rules:
- If you have enough information to evaluate the candidate, OR if the history length is {max_questions}, set "done" to true.
- Otherwise, set "done" to false and generate the next interview question in "next_question".
- The next question should be a natural follow-up probing a previous answer, or exploring a new skill from the Job Description that has not been covered.
- Keep the question concise, professional, and clear.
- Category must be technical, behavioural, or role-specific.
- Difficulty must be easy, medium, or hard.
- Return ONLY valid JSON.
- No markdown.
- No explanations.

Return exactly this schema:
{{
  "done": false,
  "next_question": {{
    "question_text": "You mentioned experience with React. Can you explain the difference between useEffect and useMemo?",
    "category": "technical",
    "difficulty": "medium"
  }}
}}

RESUME:
{resume_text[:2000]}

JOB DESCRIPTION:
{job_description[:1500]}

INTERVIEW HISTORY:
{json.dumps(history)}
"""

    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.4,
            timeout=25.0,
        )

        content = response.choices[0].message.content

        print("\n===== CONVERSATIONAL NEXT STEP RAW =====")
        print(content)
        print("========================================\n")

        result = _clean_json_response(content)
        done = result.get("done", False)
        next_q = result.get("next_question")

        if done or not next_q or not next_q.get("question_text"):
            return {"done": True, "next_question": None}

        return {
            "done": False,
            "next_question": {
                "question_text": next_q["question_text"].strip(),
                "category": next_q.get("category", "technical"),
                "difficulty": next_q.get("difficulty", "medium")
            }
        }

    except Exception as e:
        print("CONVERSATIONAL NEXT QUESTION ERROR:", e)
        return {"done": True, "next_question": None}
