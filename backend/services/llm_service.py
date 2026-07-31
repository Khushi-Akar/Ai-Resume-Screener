import json
import os
import time
import logging
import openai
from fastapi import HTTPException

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

logger = logging.getLogger("llm_service")

class DailyQuotaExceededError(Exception):
    def __init__(self, message="Daily free usage limit reached, please try again later"):
        super().__init__(message)

llm_call_measurements = []

def _call_openrouter_api(
    messages: list,
    temperature: float = 0.2,
    timeout: float = 25.0,
    max_tokens: int = None,
    response_format: dict = None,
    model: str = None
):
    import os
    measure_llm = os.getenv("MEASURE_LLM") == "true"
    
    if measure_llm:
        import inspect
        caller_name = "unknown"
        for frame in inspect.stack()[1:]:
            if frame.function not in ("_call_openrouter_api", "wrapper"):
                caller_name = frame.function
                break
        start_time = time.time()

    max_retries = 2
    for attempt in range(max_retries):
        try:
            extra_args = {}
            if max_tokens is not None:
                extra_args["max_tokens"] = max_tokens
            if response_format is not None:
                extra_args["response_format"] = response_format
            response = client.chat.completions.create(
                model=model or MODEL,
                messages=messages,
                temperature=temperature,
                timeout=timeout,
                **extra_args
            )
            
            if measure_llm:
                elapsed = time.time() - start_time
                prompt_tokens = 0
                completion_tokens = 0
                if hasattr(response, "usage") and response.usage:
                    prompt_tokens = getattr(response.usage, "prompt_tokens", 0)
                    completion_tokens = getattr(response.usage, "completion_tokens", 0)
                else:
                    # Fallback estimate
                    total_chars = sum(len(m.get("content", "")) for m in messages)
                    prompt_tokens = total_chars // 4
                    resp_text = response.choices[0].message.content if (response.choices and response.choices[0].message) else ""
                    completion_tokens = len(resp_text) // 4
                
                llm_call_measurements.append({
                    "caller": caller_name,
                    "prompt_tokens": prompt_tokens,
                    "completion_tokens": completion_tokens,
                    "time_taken": elapsed
                })
                
                print(f"[MEASURE_LLM] Caller: {caller_name} | Prompt Tokens: {prompt_tokens} | Completion Tokens: {completion_tokens} | Time: {elapsed:.2f}s")
                logger.info(f"[MEASURE_LLM] Caller: {caller_name} | Prompt Tokens: {prompt_tokens} | Completion Tokens: {completion_tokens} | Time: {elapsed:.2f}s")
                
            return response
        except openai.RateLimitError as re:
            err_msg = str(re).lower()
            is_daily_limit = "per-day" in err_msg or "per day" in err_msg or "daily" in err_msg or "quota" in err_msg or "credit" in err_msg
            
            if re.response:
                body_text = getattr(re.response, "text", "").lower()
                if "per-day" in body_text or "per day" in body_text or "daily" in body_text or "quota" in body_text or "credit" in body_text:
                    is_daily_limit = True
                
                headers = getattr(re.response, "headers", {})
                reset_header = headers.get("X-RateLimit-Reset") or headers.get("x-ratelimit-reset")
                if reset_header:
                    try:
                        reset_seconds = float(reset_header)
                        if reset_seconds > 1600000000:
                            reset_seconds = reset_seconds - time.time()
                        if reset_seconds > 60:
                            is_daily_limit = True
                    except Exception:
                        pass
                        
            if is_daily_limit:
                logger.error(f"Daily quota limit detected. Skipping retry. Error: {re}")
                raise DailyQuotaExceededError() from re
                
            if attempt < max_retries - 1:
                sleep_time = (attempt + 1) * 2
                logger.warning(f"Transient rate limit (429). Retrying in {sleep_time}s... Error: {re}")
                time.sleep(sleep_time)
                continue
            else:
                logger.error(f"Rate limit exceeded after {max_retries} attempts: {re}")
                raise
                
        except openai.APIStatusError as se:
            if se.status_code == 429:
                err_msg = str(se).lower()
                is_daily_limit = "per-day" in err_msg or "per day" in err_msg or "daily" in err_msg or "quota" in err_msg or "credit" in err_msg
                
                if se.response:
                    body_text = getattr(se.response, "text", "").lower()
                    if "per-day" in body_text or "per day" in body_text or "daily" in body_text or "quota" in body_text or "credit" in body_text:
                        is_daily_limit = True
                    
                    headers = getattr(se.response, "headers", {})
                    reset_header = headers.get("X-RateLimit-Reset") or headers.get("x-ratelimit-reset")
                    if reset_header:
                        try:
                            reset_seconds = float(reset_header)
                            if reset_seconds > 1600000000:
                                reset_seconds = reset_seconds - time.time()
                            if reset_seconds > 60:
                                is_daily_limit = True
                        except Exception:
                            pass
                            
                if is_daily_limit:
                    logger.error(f"Daily quota limit detected. Skipping retry. Error: {se}")
                    raise DailyQuotaExceededError() from se
                    
                if attempt < max_retries - 1:
                    sleep_time = (attempt + 1) * 2
                    logger.warning(f"Transient 429 APIStatusError. Retrying in {sleep_time}s... Error: {se}")
                    time.sleep(sleep_time)
                    continue
                    
            logger.error(f"OpenRouter APIStatusError (HTTP {se.status_code}): {se.response.text if se.response else se}")
            raise

def handle_llm_exception(e: Exception):
    logger.error(f"LLM API failure: {e}", exc_info=True)
    
    is_rate_limit = False
    if isinstance(e, openai.RateLimitError) or isinstance(e, DailyQuotaExceededError):
        is_rate_limit = True
    elif isinstance(e, openai.APIStatusError) and e.status_code == 429:
        is_rate_limit = True
    elif "429" in str(e) or "daily" in str(e).lower() or "quota" in str(e).lower() or "limit reached" in str(e).lower():
        is_rate_limit = True
        
    is_timeout = False
    if isinstance(e, openai.APITimeoutError):
        is_timeout = True
    elif "timeout" in str(e).lower() or "timed out" in str(e).lower():
        is_timeout = True

    if is_rate_limit:
        raise HTTPException(
            status_code=503,
            detail="Daily free usage limit reached, please try again later"
        )
    elif is_timeout:
        raise HTTPException(
            status_code=503,
            detail="Quiz generation is taking too long, please try again"
        )
    elif isinstance(e, ValueError) and "malformed" in str(e).lower():
        raise HTTPException(
            status_code=503,
            detail="AI response could not be processed, please try again."
        )
    else:
        raise HTTPException(
            status_code=503,
            detail="Our AI service is temporarily busy or has reached its usage limit. Please try again in a few minutes."
        )


def _clean_json_response(text: str):
    if text is None or (isinstance(text, str) and not text.strip()):
        raise ValueError("LLM returned empty response, likely rate-limited")
    text = text.strip()
    
    # Sanity check for JSON/Markdown code block starting characters
    stripped_text = text.strip()
    if not (stripped_text.startswith('[') or stripped_text.startswith('{') or stripped_text.startswith('`')):
        raise ValueError("Model returned non-JSON reasoning text")
        
    # Remove markdown code block wrappers safely if present
    stripped_text = text.strip()
    if "```" in stripped_text:
        first_backticks = stripped_text.find("```")
        last_backticks = stripped_text.rfind("```")
        if first_backticks != -1 and last_backticks != -1 and last_backticks > first_backticks + 3:
            # Find the newline after the first backticks to skip "json" or other labels
            first_newline = stripped_text.find('\n', first_backticks)
            if first_newline != -1 and first_newline < last_backticks:
                candidate = stripped_text[first_newline:last_backticks].strip()
                # Verify if candidate looks like JSON array or object
                if (candidate.startswith('[') and candidate.endswith(']')) or (candidate.startswith('{') and candidate.endswith('}')):
                    text = candidate
                    
    # Locate outer brackets or braces
    start_arr = text.find('[')
    start_obj = text.find('{')
    
    if start_arr == -1 and start_obj == -1:
        return json.loads(text)
        
    start_idx = start_arr if (start_arr != -1 and (start_obj == -1 or start_arr < start_obj)) else start_obj
    
    if start_idx == start_arr:
        end_idx = text.rfind(']')
    else:
        end_idx = text.rfind('}')
        
    if end_idx == -1 or end_idx < start_idx:
        return json.loads(text)
        
    cleaned = text[start_idx:end_idx + 1].strip()
    return json.loads(cleaned)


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
def score_resume(resume_text: str, job_title: str, job_description: str = "") -> dict:

    job_context = _job_context_block(job_title, job_description)

    print("\n[DIAGNOSTIC] Job context block:\n", job_context)
    print("[DIAGNOSTIC] --------------------------------------------------\n")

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
- mistakes must contain at least 2 structured objects highlighting specific spelling/grammar errors, layout formatting issues, missing links, lack of quantified achievements, vague/generic descriptions, or bad styling choices present in the candidate's resume.
  Each mistake object must have the following structure:
  - "quote": The verbatim quote or near-exact snippet from the resume (must be kept short, under 15 words).
  - "category": A clear category label representing the type of mistake (e.g., "Grammar", "Vague Phrasing", "Missing Metric/Impact", "Formatting", "Redundant Wording").
  - "explanation": A one-sentence explanation detailing specifically what is wrong with the quoted text and what the candidate should do instead to improve it.
- STRICT GROUNDING RULES FOR MISTAKES:
  - The "quote" field for every mistake MUST quote a piece of text that LITERALLY appears in the provided resume.
  - You must NOT invent or hallucinate quotes, spelling errors, typos, or content mistakes that do not actually exist in the resume text. If there are no spelling/grammar errors, focus the "mistakes" on other issues like lack of quantified achievements, vague phrasing, formatting, layout, or styling choices while quoting the relevant parts.
- Return ONLY valid JSON
- No markdown
- No explanations

Return JSON in this format:

{{
  "fit_score": <an integer between 0 and 100 representing job fit>,
  "matched_skills": [
    "<matched skill 1>",
    "<matched skill 2>",
    "<matched skill 3>"
  ],
  "missing_skills": [
    "<missing skill 1>",
    "<missing skill 2>",
    "<missing skill 3>"
  ],
  "summary": "<a paragraph summarizing candidate's fit>",
  "recommendations": [
    "<recommendation 1>",
    "<recommendation 2>",
    "<recommendation 3>",
    "<recommendation 4>"
  ],
  "mistakes": [
    {{
      "quote": "<verbatim quoted problematic snippet from the resume, under 15 words>",
      "category": "<e.g., 'Grammar', 'Vague Phrasing', 'Missing Metric/Impact', 'Formatting', 'Redundant Wording'>",
      "explanation": "<one-sentence explanation of what is wrong and what to do instead>"
    }},
    {{
      "quote": "<verbatim quoted problematic snippet from the resume, under 15 words>",
      "category": "<e.g., 'Grammar', 'Vague Phrasing', 'Missing Metric/Impact', 'Formatting', 'Redundant Wording'>",
      "explanation": "<one-sentence explanation of what is wrong and what to do instead>"
    }}
  ]
}}

RESUME:
{resume_text}

{job_context}
"""

    try:
        print("\n[DIAGNOSTIC] LLM Prompt content:\n", prompt.encode('ascii', errors='replace').decode('ascii'))
    except Exception as pe:
        print(f"[DIAGNOSTIC] Could not print prompt content: {pe}")
    print("[DIAGNOSTIC] --------------------------------------------------\n")
    
    response = _call_openrouter_api(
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
    try:
        print(content.encode('ascii', errors='replace').decode('ascii'))
    except Exception as ce:
        print("Could not print raw content:", ce)
    print("============================\n")

    try:
        result = _clean_json_response(content)
    except Exception as json_err:
        logger.error(f"Failed to parse LLM JSON response: {content}. Error: {json_err}")
        raise ValueError("Malformed AI response format") from json_err

    result.setdefault("fit_score", 0)
    result.setdefault("matched_skills", [])
    result.setdefault("missing_skills", [])
    result.setdefault("summary", "")
    result.setdefault("recommendations", [])
    result.setdefault("mistakes", [])

    # Sanity check for fabricated mistakes (grounding validation)
    cleaned_mistakes = []
    for mistake in result.get("mistakes", []):
        if isinstance(mistake, str):
            # Gracefully convert old or hallucinated string values to structured dict format
            mistake = {
                "quote": mistake,
                "category": "General",
                "explanation": "Please review this snippet from your resume."
            }
        
        if not isinstance(mistake, dict):
            continue

        quote = mistake.get("quote", "")
        category = mistake.get("category", "")
        explanation = mistake.get("explanation", "")

        if not isinstance(quote, str):
            quote = str(quote)

        # Check if the quote is actually in the resume text
        if quote:
            clean_quoted = quote.strip()
            # If the LLM wrapped the quote in extra quotes, strip them
            if (clean_quoted.startswith('"') and clean_quoted.endswith('"')) or (clean_quoted.startswith("'") and clean_quoted.endswith("'")):
                clean_quoted = clean_quoted[1:-1].strip()
            
            if len(clean_quoted) > 1:
                if clean_quoted.lower() not in resume_text.lower():
                    print(f"[WARNING] Dropping fabricated mistake: {repr(mistake)} (quoted text '{clean_quoted}' not found in resume)")
                    logger.warning(f"Dropping fabricated mistake: {repr(mistake)} (quoted text '{clean_quoted}' not found in resume)")
                    continue
        
        cleaned_mistakes.append(mistake)

    result["mistakes"] = cleaned_mistakes

    return result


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
        response = _call_openrouter_api(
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
        response = _call_openrouter_api(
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
        response = _call_openrouter_api(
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
structure, fixing EVERY item in the mistakes list below. Each mistake includes
the exact original quote, its category, and an explanation of what's wrong —
treat each one as a required edit, not a suggestion.

MISTAKES TO FIX (you MUST resolve every single one):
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

MISTAKE-RESOLUTION CHECK (do this before returning your answer):
For every entry in MISTAKES TO FIX, go find the flagged quote in your rewritten
summary/experience/projects bullets. If that exact wording, or something close
enough that the same problem still exists, is still present — revise it again.
A mistake is only resolved when the underlying issue (vague phrasing, redundant
wording, grammar, missing structure, weak framing) is actually gone, not when
the sentence has merely been touched.

SECTION ORDER:
Look at the order sections appear in the ORIGINAL RESUME TEXT below (e.g. the
candidate may put Education right after Summary, or at the very end — do not
assume). Return a "section_order" array listing only the sections that have
real content, using these exact keys: "summary", "education", "skills",
"experience", "projects", "certifications" — in the SAME order they appear in
the original resume. Do not reorder sections to a "standard" template.

- Return ONLY valid JSON. No markdown. No explanations outside the JSON.

Return exactly this schema:
{{
  "full_name": "Jane Doe",
  "contact_line": "jane.doe@email.com | +1 555 123 4567 | linkedin.com/in/janedoe | City, State",
  "section_order": ["summary", "education", "skills", "experience", "projects", "certifications"],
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

If a section (projects, certifications) has no content in the original resume, return it as an empty list and omit its key from "section_order".

ORIGINAL RESUME TEXT:
{resume_text}
"""

    try:
        response = _call_openrouter_api(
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

        valid_keys = {"summary", "education", "skills", "experience", "projects", "certifications"}
        order = result.get("section_order")
        if not isinstance(order, list) or not all(k in valid_keys for k in order):
            order = ["summary", "skills", "experience", "projects", "education", "certifications"]
        result["section_order"] = order

        return result

    except Exception as e:
        print("RESUME REWRITE ERROR:", e)
        raise
