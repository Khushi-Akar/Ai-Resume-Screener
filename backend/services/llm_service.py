import json
import os
import time
import logging
import openai
import asyncio
import httpx
from fastapi import HTTPException
from datetime import datetime

from pathlib import Path
from dotenv import load_dotenv
from openai import OpenAI

_backend_env = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_backend_env if _backend_env.exists() else None)

API_KEY = os.getenv("OPENROUTER_API_KEY")

if not API_KEY:
    raise ValueError("OPENROUTER_API_KEY not found in .env")

client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=API_KEY,
    timeout=httpx.Timeout(30.0, connect=8.0, read=25.0, write=10.0),
    max_retries=0,
)

from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
_executor = ThreadPoolExecutor(max_workers=16)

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
    model: str = None,
    hard_timeout: float = 45.0,
    max_retries: int = 2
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

    for attempt in range(max_retries):
        try:
            extra_args = {}
            if max_tokens is not None:
                extra_args["max_tokens"] = max_tokens
            if response_format is not None:
                extra_args["response_format"] = response_format

            q_size = _executor._work_queue.qsize() if hasattr(_executor, "_work_queue") else 0
            thread_count = len(_executor._threads) if hasattr(_executor, "_threads") else 0
            logger.info(f"[LLM EXECUTOR] Attempt {attempt+1}/{max_retries} | Active Threads: {thread_count}/16 | Queued: {q_size}")

            req_timeout = httpx.Timeout(timeout=timeout, connect=8.0, read=timeout, write=10.0)

            def _execute_api_call():
                return client.chat.completions.create(
                    model=model or MODEL,
                    messages=messages,
                    temperature=temperature,
                    timeout=req_timeout,
                    **extra_args
                )
            future = _executor.submit(_execute_api_call)
            try:
                response = future.result(timeout=hard_timeout)
            except FuturesTimeoutError as e:
                raise TimeoutError("OpenRouter request timed out") from e
            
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
                
                logger.info("[MEASURE_LLM] Caller: %s | Prompt Tokens: %s | Completion Tokens: %s | Time: %.2fs", caller_name, prompt_tokens, completion_tokens, elapsed)
                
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
        except (openai.APIConnectionError, ConnectionError, httpx.ConnectError) as ce:
            if attempt < max_retries - 1:
                logger.warning(f"OpenRouter connection error. Retrying request (attempt {attempt + 1})... Error: {ce}")
                continue
            else:
                logger.error(f"OpenRouter connection error after {max_retries} attempts: {ce}")
                raise HTTPException(
                    status_code=503,
                    detail="Could not reach the AI service — please check your internet connection and try again"
                )
        except (openai.APITimeoutError, httpx.TimeoutException, asyncio.TimeoutError, TimeoutError, FuturesTimeoutError) as te:
            if attempt < max_retries - 1:
                logger.warning(f"OpenRouter timeout reached. Retrying request (attempt {attempt + 1})... Error: {te}")
                continue
            else:
                logger.error(f"OpenRouter timeout reached after {max_retries} attempts: {te}")
                raise HTTPException(
                    status_code=504,
                    detail="The AI service took too long to respond. Please try again."
                )

def handle_llm_exception(e: Exception):
    logger.error(f"LLM API failure: {e}", exc_info=True)
    if isinstance(e, HTTPException):
        raise e
    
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
            status_code=504,
            detail="The AI service took too long to respond. Please try again."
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
    
    # Strip <thought>...</thought> tags if present (e.g. from DeepSeek R1 models)
    import re
    text = re.sub(r"<thought>.*?</thought>", "", text, flags=re.DOTALL).strip()
    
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


def is_valid_job_description(text: str) -> bool:
    """
    Does a fast, rule-based sanity check on the job description to reject
    gibberish, invalid, or keyboard-mash inputs without using an LLM.
    """
    if not text:
        return False
    
    stripped = text.strip()
    if len(stripped) < 40:
        return False
    
    # Reject if the text has no spaces at all beyond a short length (single long token)
    if ' ' not in stripped and len(stripped) > 25:
        return False

    # Check ratio of vowels and spaces to total characters
    vowels = set("aeiouAEIOU")
    num_vowels = sum(1 for char in stripped if char in vowels)
    num_spaces = sum(1 for char in stripped if char.isspace())
    total_len = len(stripped)

    ratio = (num_vowels + num_spaces) / total_len
    if ratio < 0.20:
        return False

    # Check for maximum word length (to catch long mashed strings with occasional spaces)
    words = stripped.split()
    if words:
        max_word_len = max(len(w) for w in words)
        if max_word_len > 35:
            return False

    # Check common English words to distinguish technical jargon from pure gibberish mashing
    import re
    common_words = {
        "the", "and", "for", "with", "you", "our", "team", "work", "role", 
        "job", "skills", "experience", "looking", "candidate", "position", 
        "develop", "engineer", "manage", "require", "qualification", "responsibilit", 
        "maintaining", "build", "design", "professional", "successful", "career",
        "knowledge", "ability", "degree", "education", "years", "full-time", "part-time"
    }
    
    text_words = [re.sub(r'[^a-zA-Z]', '', w).lower() for w in words]
    has_common_word = any(w in common_words for w in text_words if w)
    
    if len(text_words) > 10 and not has_common_word:
        return False

    return True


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
    original_jd = (job_description or "").strip()
    jd_used = True

    if original_jd:
        if not is_valid_job_description(original_jd):
            logger.info("Job description was rejected as invalid/gibberish. Falling back to title-only scoring.")
            job_description = ""
            jd_used = False

    job_context = _job_context_block(job_title, job_description)

    current_date = datetime.now().strftime("%B %d, %Y")

    prompt = f"""
You are an expert ATS (Applicant Tracking System) and career coach.

Analyze the resume against the target role below. If a full job description
is given, prioritize its specific requirements. If only a job title is given,
use your knowledge of what that role typically requires.

RULES:
- Today's date is {current_date}. Use this to determine if any dates in the resume are genuinely in the future. Do not flag past dates (any date before today) as future dates or instruct the user to correct them.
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
        response = _call_openrouter_api(
            messages=[
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.2,
            timeout=40.0,
            hard_timeout=50.0,
        )

        content = response.choices[0].message.content

        result = _clean_json_response(content)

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
                        logger.warning("Dropping fabricated mistake: %r (quoted text '%s' not found in resume)", mistake, clean_quoted)
                        continue
            
            cleaned_mistakes.append(mistake)

        result["mistakes"] = cleaned_mistakes
        result["jd_used"] = jd_used
        return result

    except Exception as e:
        if original_jd:
            logger.warning("First LLM attempt failed with JD. Retrying without JD (title-only). Error: %s", e)
            retry_result = score_resume(resume_text, job_title, job_description="")
            retry_result["jd_used"] = False
            return retry_result
        else:
            logger.error(f"Failed to parse or execute LLM JSON response: {e}")
            raise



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
            timeout=45.0,
            hard_timeout=55.0,
            max_retries=1
        )

        content = response.choices[0].message.content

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

        logger.error("QUESTION GENERATION ERROR: %s", e)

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

        result = _clean_json_response(content)

        result.setdefault("answer_score", 0)
        result.setdefault("feedback", "")
        result.setdefault("strengths", [])
        result.setdefault("improvements", [])

        return result

    except Exception as e:

        logger.error("ANSWER EVALUATION ERROR: %s", e)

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
        logger.error("CONVERSATIONAL NEXT QUESTION ERROR: %s", e)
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

    current_date = datetime.now().strftime("%B %d, %Y")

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
- Today's date is {current_date}. Use this to determine if any dates in the resume are genuinely in the future. Do not flag or treat past dates (any date before today) as future dates.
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
For every entry in MISTAKES TO FIX, check if the flagged quote or issue is present in ANY of the rewritten fields (including `contact_line`, `summary`, `skills`, `experience`, `projects`, `education`, and `certifications`). If the issue or the exact/similar problematic text is still present, revise it again.
- A mistake is only resolved when the underlying issue (including vague phrasing, redundant wording, grammar, spelling, missing structure, weak framing, or formatting-category issues like incomplete URLs / missing "https://" prefixes) is actually corrected.
- Specifically, for formatting issues with links or URLs in the contact line or elsewhere (e.g., missing "https://" prefixes like "github.com/..." or "linkedin.com/..."), you MUST correct them by adding the "https://" prefix (e.g., "https://github.com/..." and "https://linkedin.com/...").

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
  "contact_line": "jane.doe@email.com | +1 555 123 4567 | https://linkedin.com/in/janedoe | City, State",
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
        logger.exception("RESUME REWRITE ERROR: %s", e)
        raise


def tailor_resume_for_jd(resume_text: str, job_title: str, job_description: str) -> dict:
    """
    Rewrites the resume to align with a SPECIFIC job description — reordering
    and emphasizing real, existing experience/skills that match the posting,
    without fabricating anything. Distinct from rewrite_resume_for_ats(), which
    fixes previously flagged mistakes rather than targeting a specific JD.
    """
    job_title = (job_title or "").strip()
    original_jd = (job_description or "").strip()
    jd_used = True

    if original_jd:
        if not is_valid_job_description(original_jd):
            logger.info("Job description was rejected as invalid/gibberish in tailoring. Falling back to title-only.")
            job_description = ""
            jd_used = False

    current_date = datetime.now().strftime("%B %d, %Y")

    prompt = f"""
You are an expert resume writer helping a candidate tailor their existing resume
to a SPECIFIC job posting, without inventing anything new.

TARGET ROLE: "{job_title or 'Not specified'}"

JOB DESCRIPTION:
{job_description[:2500]}

YOUR TASK:
1. Identify which real skills, tools, and experiences already in the candidate's
   resume genuinely match requirements in this job description.
2. Reorder and rephrase (not fabricate) the summary, skills, and bullet points
   so the most JD-relevant, truthful material appears first and is framed in
   language that mirrors the posting's terminology, ONLY where that terminology
   truthfully describes what the candidate already did.
3. Identify skills/requirements the JD asks for that are NOT evidenced anywhere
   in the resume — list these separately, do not add them to the resume itself.

HARD RULES — DO NOT VIOLATE:
- Today's date is {current_date}. Use this to determine if any dates in the resume are genuinely in the future. Do not flag or treat past dates (any date before today) as future dates.
- NEVER invent work experience, job titles, companies, employment dates, degrees,
  certifications, or skills not already present in the original resume text.
- You MAY reorder, rephrase, and re-emphasize real content to mirror the JD's
  language and priorities.
- You MAY reorganize sections, fix grammar/formatting, and improve clarity.
- Use plain, single-column, ATS-safe structure only: no tables, no columns,
  no graphics, no icons, no text boxes.
- Return ONLY valid JSON. No markdown. No explanations outside the JSON.

Return exactly this schema:
{{
  "full_name": "Jane Doe",
  "contact_line": "jane.doe@email.com | +1 555 123 4567 | https://linkedin.com/in/janedoe | City, State",
  "section_order": ["summary", "skills", "experience", "projects", "education", "certifications"],
  "summary": "2-3 sentence summary tailored specifically to this job description, using only real experience.",
  "skills": ["Skill most relevant to this JD first", "..."],
  "experience": [
    {{
      "title": "Software Engineer",
      "company": "Acme Corp",
      "dates": "Jun 2022 - Present",
      "bullets": ["Bullet rephrased to mirror JD language where truthful", "..."]
    }}
  ],
  "education": [
    {{ "degree": "B.Tech in Computer Science", "institution": "XYZ University", "dates": "2019 - 2023" }}
  ],
  "projects": [
    {{ "name": "Project Name", "bullets": ["Outcome-focused bullet"] }}
  ],
  "certifications": ["Certification name, if any were in the original resume"],
  "matched_keywords": ["Keyword/skill from the JD that the candidate genuinely has"],
  "missing_keywords": ["Keyword/skill the JD wants but the resume doesn't evidence"],
  "tailoring_note": "One sentence describing what was emphasized or reordered for this specific posting."
}}

If a section (projects, certifications) has no content, return it as an empty list.

ORIGINAL RESUME TEXT:
{resume_text}
"""
    try:
        response = _call_openrouter_api(
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2,
            timeout=100.0,
            hard_timeout=110.0,
            max_retries=1
        )
        content = response.choices[0].message.content
        result = _clean_json_response(content)
        result.setdefault("full_name", "")
        result.setdefault("contact_line", "")
        result.setdefault("summary", "")
        result.setdefault("skills", [])
        result.setdefault("experience", [])
        result.setdefault("education", [])
        result.setdefault("projects", [])
        result.setdefault("certifications", [])
        result.setdefault("matched_keywords", [])
        result.setdefault("missing_keywords", [])
        result.setdefault("tailoring_note", "")

        valid_keys = {"summary", "education", "skills", "experience", "projects", "certifications"}
        order = result.get("section_order")
        if not isinstance(order, list) or not all(k in valid_keys for k in order):
            order = ["summary", "skills", "experience", "projects", "education", "certifications"]
        result["section_order"] = order
        result["jd_used"] = jd_used
        return result
    except Exception as e:
        is_timeout_or_quota = (
            isinstance(e, (HTTPException, DailyQuotaExceededError)) or
            "timed out" in str(e).lower() or
            "timeout" in str(e).lower() or
            (isinstance(e, HTTPException) and e.status_code in (504, 429, 503))
        )
        if original_jd and not is_timeout_or_quota:
            logger.warning("First LLM attempt for tailoring failed with JD (non-timeout error). Retrying without JD (title-only). Error: %s", e)
            retry_result = tailor_resume_for_jd(resume_text, job_title, job_description="")
            retry_result["jd_used"] = False
            return retry_result
        else:
            logger.exception("TAILOR FOR JD ERROR: %s", e)
            raise



def check_ats_parseability(file_bytes: bytes) -> dict:
    """
    Performs rule-based parser checks on the resume PDF:
    - Text-extractable check: checks length/content.
    - Layout check: detects multi-column/table layouts.
    - Font/encoding check: flags mojibake/encoding issues (soft warning only).
    - Section headers: Experience, Education, Skills, Contact.
    - Contact info: email and phone extraction.
    - Bullet/structure sanity check: checks for list items, text density.
    """
    import fitz
    import re

    is_parseable = True
    overall_pass = True
    layout_issues = []
    suggestions = []
    sections_detected = []
    contact_info_found = False

    try:
        with fitz.open(stream=file_bytes, filetype="pdf") as doc:
            # 1. Text extraction and extractability check
            has_text = False
            full_text_list = []
            for page in doc:
                text = page.get_text("text")
                if text.strip():
                    has_text = True
                full_text_list.append(text)
            
            resume_text = "\n".join(full_text_list)
            
            if not has_text or len(resume_text.strip()) < 100:
                is_parseable = False
                overall_pass = False
                layout_issues.append("PDF appears to be a scanned image or has non-extractable text.")
                suggestions.append("Ensure your PDF is exported directly from a word processor (e.g. Word, Google Docs) and is not a scanned image/photo.")
                return {
                    "is_parseable": False,
                    "sections_detected": [],
                    "contact_info_found": False,
                    "layout_issues": layout_issues,
                    "overall_pass": False,
                    "suggestions": suggestions,
                    "ats_score": 0
                }

            # 2. Layout check: detect multi-column or table layouts
            multi_column = False
            for page in doc:
                blocks = page.get_text("blocks")
                # Filter text blocks (block type 0 is text)
                text_blocks = [b for b in blocks if b[6] == 0]
                # Sort by y0 (top coordinate)
                text_blocks.sort(key=lambda b: b[1])
                
                for i in range(len(text_blocks)):
                    for j in range(i + 1, len(text_blocks)):
                        b1 = text_blocks[i]
                        b2 = text_blocks[j]
                        # Check vertical overlap
                        y_overlap = not (b1[3] < b2[1] or b2[3] < b1[1])
                        if y_overlap:
                            # Horizontal separation: check if b1 is to the left of b2 or vice-versa with a gap
                            h_separated = (b1[2] + 40 < b2[0]) or (b2[2] + 40 < b1[0])
                            if h_separated and len(b1[4].strip()) > 15 and len(b2[4].strip()) > 15:
                                multi_column = True
                                break
                    if multi_column:
                        break
                if multi_column:
                    break

            if multi_column:
                layout_issues.append("Multi-column layout or complex table structure detected.")
                suggestions.append("Use a simple single-column layout. ATS parsers read from left to right across the page and can get confused by side-by-side columns of text.")

            # 3. Font/encoding check (soft warning only)
            encoding_issue = False
            replacement_count = resume_text.count("\ufffd")
            if replacement_count >= 3:
                encoding_issue = True
            
            mojibake_pattern = re.search(r"â€|Ã¢|Ã©|Ã¯|ï¿½", resume_text)
            if mojibake_pattern:
                encoding_issue = True

            if encoding_issue:
                suggestions.append("Suggestion: Check for potential character corruption or font encoding issues (e.g. U+FFFD / replacement characters). Make sure to export your PDF using standard fonts like Arial or Calibri.")

    except Exception as e:
        logger.error("Error in check_ats_parseability PyMuPDF: %s", e)
        is_parseable = False
        overall_pass = False
        layout_issues.append("Could not parse PDF file structure.")
        suggestions.append("Check that your PDF file is not corrupt and is readable by standard PDF viewers.")
        return {
            "is_parseable": False,
            "sections_detected": [],
            "contact_info_found": False,
            "layout_issues": layout_issues,
            "overall_pass": False,
            "suggestions": suggestions,
            "ats_score": 0
        }

    # Clean text for regex checks
    cleaned_text = re.sub(r"\n{3,}", "\n\n", resume_text)
    cleaned_text = re.sub(r" {2,}", " ", cleaned_text)
    text_lower = cleaned_text.lower()

    # 4. Section headers check
    if re.search(r"\b(experience|work\s+history|employment\s+history|professional\s+experience|career\s+history|work\s+experience)\b", text_lower):
        sections_detected.append("Experience")
    if re.search(r"\b(education|academic\s+background|academics|degrees|qualifications|academic\s+history)\b", text_lower):
        sections_detected.append("Education")
    if re.search(r"\b(skills|expertise|competencies|technical\s+skills|core\s+competencies|technologies)\b", text_lower):
        sections_detected.append("Skills")
    if re.search(r"\b(contact|personal\s+info|links|socials|phone|email|linkedin|address)\b", text_lower):
        sections_detected.append("Contact")

    missing_sections = [s for s in ["Experience", "Education", "Skills", "Contact"] if s not in sections_detected]
    if missing_sections:
        layout_issues.append(f"Missing or unrecognized standard sections: {', '.join(missing_sections)}.")
        suggestions.append(f"Add clear, standard headings for {', '.join(missing_sections)}. Using standard headings like 'Experience', 'Education', 'Skills', and 'Contact' helps ATS index your content accurately.")

    # 5. Contact info check
    email_pattern = r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}"
    phone_pattern = r"\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b"
    has_email = bool(re.search(email_pattern, cleaned_text))
    has_phone = bool(re.search(phone_pattern, cleaned_text))
    contact_info_found = has_email or has_phone

    if not contact_info_found:
        layout_issues.append("No contact details (email or phone number) detected.")
        suggestions.append("Ensure your email address and phone number are clearly visible at the top of your resume so employers can contact you.")

    # 6. Bullet/structure sanity check
    bullet_chars = ["•", "●", "▪", "◦", "■", "*", "•", "–"]
    has_bullets = any(bc in cleaned_text for bc in bullet_chars)
    lines = cleaned_text.split("\n")
    lines_with_bullets = [l for l in lines if l.strip().startswith(("-", "*", "•", "●", "▪", "◦", "■"))]

    if not has_bullets and len(lines_with_bullets) < 3:
        layout_issues.append("Lack of standard bullet points for lists.")
        suggestions.append("Format your roles, achievements, and responsibilities as bulleted lists using standard bullet symbols (e.g. • or -) rather than paragraph text.")

    paragraphs = cleaned_text.split("\n\n")
    dense_paragraphs = False
    for p in paragraphs:
        if len(p.strip()) > 800 and not any(bc in p for bc in bullet_chars):
            dense_paragraphs = True
            break
    if dense_paragraphs:
        layout_issues.append("Excessively dense paragraphs of text detected.")
        suggestions.append("Break down long paragraphs (over 800 characters) into concise bullet points to make them easier to parse.")

    # Calculate weighted 0-100 ATS Score
    # 1. File Type & Text Extractability: 30 pts max
    score_file_type = 30 if is_parseable else 0

    # 2. Contact Details Found: 15 pts max
    score_contact_info = 15 if contact_info_found else 0

    # 3. Standard Section Headings: 20 pts max (5 pts per detected section)
    score_sections = min(20, len(sections_detected) * 5)

    # 4. Layout, Column & Font Sanity: 20 pts max
    # Full pass = 20 pts, Single column with font warning = 10 pts (50%), Multi-column = 0 pts
    if multi_column:
        score_layout_font = 0
    elif encoding_issue:
        score_layout_font = 10
    else:
        score_layout_font = 20

    # 5. Bullet & Structure Sanity: 15 pts max
    # Full pass = 15 pts, 1 issue (missing bullets OR dense text) = 7.5 pts, 2 issues = 0 pts
    bullet_issue = (not has_bullets and len(lines_with_bullets) < 3)
    if bullet_issue and dense_paragraphs:
        score_bullet_structure = 0
    elif bullet_issue or dense_paragraphs:
        score_bullet_structure = 7.5
    else:
        score_bullet_structure = 15

    total_score = score_file_type + score_contact_info + score_sections + score_layout_font + score_bullet_structure
    ats_score = max(0, min(100, int(round(total_score))))
    overall_pass = ats_score >= 80

    return {
        "is_parseable": is_parseable,
        "sections_detected": sections_detected,
        "contact_info_found": contact_info_found,
        "layout_issues": layout_issues,
        "overall_pass": overall_pass,
        "suggestions": suggestions,
        "ats_score": ats_score
    }


def analyze_resume_content(resume_text: str) -> dict:
    """
    Performs LLM-based Tier 2 Deep Content Analysis evaluating:
    - Summary strength & executive clarity
    - Weak/vague sentence phrasing & passive voice
    - Missing quantifiable impact/metrics
    - Actionable, high-impact rewrite suggestions per flagged issue
    Validates exact quote grounding against original resume text.
    """
    prompt = f"""You are an expert executive resume reviewer and ATS content quality auditor.
Analyze the following resume text strictly for writing quality, impact, bullet strength, and clarity.

CRITICAL GROUNDING INSTRUCTION:
- Every flagged issue MUST include a "quote" field containing an EXACT, VERBATIM phrase or sentence from the candidate's resume.
- NEVER invent, paraphrase, or hallucinate quoted text in the "quote" field. If a quote does not appear character-for-character in the resume text, it will be automatically rejected.

EVALUATION CRITERIA:
1. Summary Strength & Executive Clarity: Is the professional summary/objective compelling, concise, and targeted?
2. Weak/Vague Phrasing: Identify passive phrasing, weak verbs ("responsible for", "assisted with", "helped out"), filler words, or vague assertions.
3. Missing Quantifiable Impact: Identify bullet points that describe tasks without measurable outcomes, numbers, percentages, dollar values, or metrics.
4. Actionable Rewrites: For each flagged issue, provide a high-impact, concrete rewrite suggestion.

Respond ONLY with a valid JSON object strictly matching this schema:
{{
  "content_score": <integer 0-100 indicating content quality & writing impact>,
  "summary_critique": "<2-3 sentence overview of executive summary strength and overall writing impression>",
  "flagged_issues": [
    {{
      "quote": "<EXACT VERBATIM QUOTE FROM RESUME TEXT>",
      "category": "<'Weak Phrasing' | 'Missing Metrics' | 'Vague Claim' | 'Passive Voice'>",
      "explanation": "<1-2 sentence explanation of why this snippet is weak>",
      "suggested_fix": "<concrete rewritten bullet or phrase demonstrating high impact and active voice>"
    }}
  ]
}}

RESUME TEXT:
{resume_text}
"""

    try:
        response = _call_openrouter_api(
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2,
            timeout=40.0,
            hard_timeout=55.0
        )
        content = response.choices[0].message.content
        result = _clean_json_response(content)

        result.setdefault("content_score", 70)
        result.setdefault("summary_critique", "Resume content analyzed.")
        result.setdefault("flagged_issues", [])

        # Validate verbatim quote grounding against resume_text
        valid_issues = []
        for issue in result.get("flagged_issues", []):
            if isinstance(issue, dict):
                quote = str(issue.get("quote", "")).strip()
                if (quote.startswith('"') and quote.endswith('"')) or (quote.startswith("'") and quote.endswith("'")):
                    quote = quote[1:-1].strip()
                
                if quote and len(quote) > 1:
                    if quote.lower() in resume_text.lower():
                        issue["quote"] = quote
                        valid_issues.append(issue)
                    else:
                        logger.warning(f"Dropping hallucinated quote in analyze_resume_content: {quote}")

        result["flagged_issues"] = valid_issues
        return result

    except Exception as e:
        logger.error(f"Error in analyze_resume_content: {e}")
        return {
            "content_score": 65,
            "summary_critique": "Failed to generate complete deep content audit due to API error. Please try again.",
            "flagged_issues": []
        }


