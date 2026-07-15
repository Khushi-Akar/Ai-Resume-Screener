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


# =====================================================
# ATS-Friendly Resume Rewrite
# =====================================================
def rewrite_resume_for_ats(
    resume_text: str,
    job_title: str,
    job_description: str,
    mistakes: list,
    missing_skills: list,
    recommendations: list
) -> dict:
    """
    Rewrites the resume into a clean, ATS-friendly structured format,
    fixing the specific mistakes already flagged for this session.

    IMPORTANT: the model is explicitly instructed not to invent skills,
    employers, dates, or achievements that aren't evidenced in the
    original resume text. It may only rephrase, reformat, quantify
    vague statements the person already made, and correct grammar/
    spelling/formatting/consistency issues.
    """

    job_description = (job_description or "").strip()
    job_title = (job_title or "").strip()

    job_line = f'Target role: "{job_title}"'
    if job_description:
        job_line += f"\nJob description:\n{job_description[:1500]}"
    else:
        job_line += "\n(No job description provided — optimize generally for this role title.)"

    prompt = f"""
You are an expert resume writer and ATS (Applicant Tracking System) optimization specialist.

Rewrite the candidate's resume below into a clean, single-column, ATS-friendly
structure, fixing ONLY the following previously identified issues:

MISTAKES TO FIX:
{json.dumps(mistakes)}

SUGGESTED IMPROVEMENTS TO APPLY (phrasing/structure only, see hard rule below):
{json.dumps(recommendations)}

SKILLS THE JOB WANTS THAT ARE CURRENTLY MISSING (for awareness only):
{json.dumps(missing_skills)}

{job_line}

HARD RULES — DO NOT VIOLATE:
- NEVER invent work experience, job titles, companies, employment dates, degrees,
  certifications, or skills the candidate did not already mention in their
  original resume text. This is a real person's job application; fabricated
  claims constitute resume fraud and are strictly forbidden.
- You MAY rephrase vague bullet points to be more specific, action-oriented,
  and outcome-focused, but only using information already present or clearly
  implied in the original resume.
- You MAY reorganize sections, fix grammar/spelling, standardize date formats,
  remove redundant phrasing, and improve clarity.
- You MAY add a bullet suggesting the candidate consider developing a missing
  skill only inside a note field, never inside the resume content itself.
- If a bullet lacks quantification and no real number is available in the
  source text, improve its clarity and impact wording instead of inventing
  a fake statistic.
- Use plain, single-column, ATS-safe structure only: no tables, no columns,
  no graphics, no icons, no text boxes.
- Return ONLY valid JSON. No markdown. No explanations outside the JSON.

Return exactly this schema:
{{
  "full_name": "Jane Doe",
  "contact_line": "jane.doe@email.com | +1 555 123 4567 | linkedin.com/in/janedoe | City, State",
  "summary": "2-3 sentence professional summary tailored to the target role, based only on real experience in the resume.",
  "skills": ["Python", "SQL", "..."],
  "experience": [
    {{
      "title": "Software Engineer",
      "company": "Acme Corp",
      "dates": "Jun 2022 - Present",
      "bullets": ["Improved API response time by refactoring core query logic", "..."]
    }}
  ],
  "education": [
    {{
      "degree": "B.Tech in Computer Science",
      "institution": "XYZ University",
      "dates": "2019 - 2023"
    }}
  ],
  "projects": [
    {{
      "name": "Project Name",
      "bullets": ["Brief outcome-focused bullet"]
    }}
  ],
  "certifications": ["Certification name, if any were in the original resume"],
  "improvement_note": "One short sentence noting any skills from the job description the candidate could genuinely add to this resume once they gain that experience — not claimed as current skills."
}}

If a section (projects, certifications) has no content in the original resume, return it as an empty list.

ORIGINAL RESUME TEXT:
{resume_text}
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
            timeout=30.0,
        )

        content = response.choices[0].message.content

        print("\n===== RESUME REWRITE RAW =====")
        try:
            print(content)
        except UnicodeEncodeError:
            print(content.encode('ascii', errors='replace').decode('ascii'))
        print("===============================\n")

        result = _clean_json_response(content)

        result.setdefault("full_name", "")
        result.setdefault("contact_line", "")
        result.setdefault("summary", "")
        result.setdefault("skills", [])
        result.setdefault("experience", [])
        result.setdefault("education", [])
        result.setdefault("projects", [])
        result.setdefault("certifications", [])
        result.setdefault("improvement_note", "")

        return result

    except Exception as e:
        print("RESUME REWRITE ERROR:", e)
        raise

