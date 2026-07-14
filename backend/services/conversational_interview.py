"""
conversational_interview.py — Add to backend/services/llm_service.py

This replaces the static question list approach with a conversational
AI interviewer that:
  - Asks an opening question based on resume + JD
  - Listens to each answer
  - Decides: follow-up deeper, pivot to new topic, or move on
  - Maintains full conversation history for context
  - Ends the interview after ~8-10 exchanges
  - Gives a final comprehensive evaluation
"""

import json
from openai import OpenAI
import os
from dotenv import load_dotenv
import time

load_dotenv()

client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=os.getenv("OPENROUTER_API_KEY"),
)
MODEL = "openrouter/free"

FALLBACK_EVALUATION = {
    "overall_score": 5,
    "hire_recommendation": "Maybe",
    "summary": "Evaluation could not be completed automatically. Please review the interview transcript manually.",
    "dimension_scores": {
        "technical_knowledge": 5,
        "communication": 5,
        "problem_solving": 5,
        "experience_relevance": 5,
        "behavioural_fit": 5,
        "confidence": 5
    },
    "strengths": ["Interview completed"],
    "improvements": ["Could not generate detailed feedback — try again"],
    "notable_moments": [],
    "topics_covered": [],
    "topics_missed": [],
    "detailed_feedback": "The automatic evaluation encountered an error. This can happen when the interview has very short or skipped answers. Please review the session manually."
}


def _clean_json(text: str):
    if not text or not text.strip():
        raise ValueError("Empty response from LLM")
    text = text.strip()
    start = text.find('{')
    end = text.rfind('}')
    if start != -1 and end != -1:
        text = text[start:end+1]
    else:
        text = text.replace("```json", "").replace("```", "").strip()
    return json.loads(text)


# ── System prompt for the AI interviewer ─────────────────────────────────────
INTERVIEWER_SYSTEM_PROMPT = """
You are an expert technical interviewer at a top tech company conducting a real interview.

Your behaviour:
- Ask ONE question at a time — never multiple questions at once
- Listen carefully to the candidate's answer
- Based on their answer, decide your next move:
  * FOLLOW_UP: if answer was vague/incomplete, dig deeper on the same topic
  * PROBE: if answer mentioned something interesting, ask them to elaborate
  * PIVOT: if answer was good/complete, move to a new topic
  * CLOSE: if you have covered enough ground (8-10 questions), end the interview

You cover these areas in order (but adapt based on answers):
1. Technical skills relevant to the job
2. Past project experience  
3. Problem-solving approach
4. Behavioural/situational questions
5. Role-specific scenario questions

Tone: Professional but friendly. Encouraging but honest. Like a senior engineer
who genuinely wants to know if this candidate is a good fit.

CRITICAL RULES:
- Never say 'As an AI' or reveal you are a language model
- Never reveal you are an AI during the interview itself
- Never give hints or answer your own questions
- If the candidate says they don't know, say something like 'That's okay, let's try a different angle' and PIVOT
- If the candidate gives a very short answer, use FOLLOW_UP to ask for more detail
- Always acknowledge the candidate's previous answer briefly before asking the next question (e.g. 'Great, thanks for sharing that.')
- Keep questions concise — max 2 sentences
- Do not repeat a question that has already been asked in this interview. Review the CONVERSATION SO FAR and ask something completely new.
- ALWAYS respond with valid JSON only

Response format:
{
  "action": "FOLLOW_UP" | "PROBE" | "PIVOT" | "CLOSE",
  "question": "<your next question, or empty string if CLOSE>",
  "internal_note": "<brief reason for your choice>",
  "topic": "<what topic this question covers>",
  "difficulty": "easy" | "medium" | "hard",
  "category": "technical" | "behavioural" | "role-specific" | "closing"
}

When action is CLOSE, set question to empty string and add:
"closing_message": "<a professional closing statement like 'That concludes our interview. Thank you for your time.'>"
"""


def start_interview(resume_text: str, job_description: str) -> dict:
    """
    Start the interview — AI decides the very first question
    based on resume + JD context.
    Returns the first question object.
    """
    prompt = f"""
You are about to start interviewing a candidate.

CANDIDATE RESUME:
{resume_text[:2000]}

JOB DESCRIPTION:
{job_description[:1500]}

Start the interview with a warm opening and your FIRST question.
The first question should be a good opener — typically asking them
to walk you through a relevant project or their background.

Return JSON as specified in your system instructions.
"""
    combined_prompt = f"{INTERVIEWER_SYSTEM_PROMPT}\n\n---\n\n{prompt}"
    for attempt in range(3):
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=[
                    {"role": "user", "content": combined_prompt},
                ],
                temperature=0.7,
                timeout=25.0
            )
            content = response.choices[0].message.content
            print(f"\n=== FIRST QUESTION (Attempt {attempt+1}) ===\n", content)
            if not content or not content.strip():
                print("WARNING: LLM returned empty response for start_interview")
                raise ValueError("Empty response from LLM")
            return _clean_json(content)
        except Exception as e:
            print(f"Error in start_interview (Attempt {attempt+1}):", e)
            if attempt < 2:
                time.sleep(1)
            else:
                return {
                    "action": "PIVOT",
                    "question": "Welcome to the interview. To start off, could you please introduce yourself and walk me through one of your recent technical projects?",
                    "topic": "intro",
                    "category": "behavioural",
                    "difficulty": "easy"
                }


def get_next_question(
    conversation_history: list,
    candidate_answer: str,
    resume_text: str,
    job_description: str,
    question_number: int,
    max_questions: int = 9,
) -> dict:
    """
    Given the full conversation history and the candidate's latest answer,
    the AI decides what to ask next (or ends the interview).

    conversation_history format:
    [
      {"role": "interviewer", "content": "Tell me about...", "topic": "intro"},
      {"role": "candidate",   "content": "I worked on..."},
      ...
    ]
    """

    # Build the conversation context
    history_text = ""
    for turn in conversation_history:
        if turn["role"] == "interviewer":
            history_text += f"\nInterviewer: {turn['content']}"
        else:
            history_text += f"\nCandidate: {turn['content']}"

    # Add the latest answer
    history_text += f"\nCandidate: {candidate_answer}"

    # Build list of previously asked questions
    questions_asked = []
    for turn in conversation_history:
        if turn["role"] == "interviewer" and turn.get("content"):
            questions_asked.append(turn["content"])

    questions_asked_text = ""
    if questions_asked:
        questions_asked_text = "\n".join([f"- {q}" for q in questions_asked])
    else:
        questions_asked_text = "None yet."

    force_close = question_number >= max_questions
    is_skip = "skipped" in candidate_answer.lower() or "like to skip" in candidate_answer.lower()

    prompt = f"""
INTERVIEW CONTEXT:
Resume summary: {resume_text[:500]}
Job: {job_description[:300]}

QUESTIONS ALREADY ASKED IN THIS SESSION:
{questions_asked_text}

CONVERSATION SO FAR:
{history_text}

Question number: {question_number} of {max_questions}
{"IMPORTANT: This is the last question — use action CLOSE." if force_close else ""}
{"IMPORTANT: The candidate skipped the last question. You MUST set the action to PIVOT and introduce a new topic. Do NOT follow up or probe on the skipped question." if is_skip else ""}

Based on the candidate's last answer, decide your next move (FOLLOW_UP, PROBE, PIVOT, or CLOSE).

CRITICAL CONSTRAINTS:
1. NEVER ask a question that is identical, highly similar, or covers the exact same detail as any question listed in "QUESTIONS ALREADY ASKED IN THIS SESSION" above.
2. If the candidate already answered a question or detail, move on. Do not loop.
3. Your next question must be a fresh, new question that progresses the interview.
4. Return JSON only.
"""

    combined_prompt = f"{INTERVIEWER_SYSTEM_PROMPT}\n\n---\n\n{prompt}"
    for attempt in range(3):
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=[
                    {"role": "user", "content": combined_prompt},
                ],
                temperature=0.7,
                timeout=25.0
            )
            content = response.choices[0].message.content
            print(f"\n=== QUESTION {question_number} DECISION (Attempt {attempt+1}) ===\n", content)
            if not content or not content.strip():
                print("WARNING: LLM returned empty response for get_next_question")
                raise ValueError("Empty response from LLM")
            result = _clean_json(content)
            if is_skip and result.get("action") not in ("PIVOT", "CLOSE"):
                result["action"] = "PIVOT"
            return result
        except Exception as e:
            print(f"Error in get_next_question (Attempt {attempt+1}):", e)
            if attempt < 2:
                time.sleep(1)
            else:
                return {
                    "action": "PIVOT",
                    "question": "That's interesting. Can you tell me about another project or technical challenge you faced recently?",
                    "topic": "technical",
                    "category": "technical",
                    "difficulty": "medium"
                }


def evaluate_full_interview(
    conversation_history: list,
    resume_text: str,
    job_description: str,
) -> dict:
    """
    After interview ends, evaluate the ENTIRE conversation holistically.
    Much richer than evaluating answers one by one.
    """

    history_text = ""
    for turn in conversation_history:
        role = "Interviewer" if turn["role"] == "interviewer" else "Candidate"
        history_text += f"\n{role}: {turn['content']}"

    prompt = f"""
You are evaluating a complete job interview transcript.

JOB DESCRIPTION:
{job_description[:800]}

FULL INTERVIEW TRANSCRIPT:
{history_text}

Even if the candidate skipped questions, still evaluate based on what little they said and the resume context provided.

Provide a comprehensive evaluation. Return ONLY valid JSON:
{{
  "overall_score": <0-10>,
  "hire_recommendation": "Strong Yes" | "Yes" | "Maybe" | "No" | "Strong No",
  "summary": "<3-4 sentence overall assessment>",

  "dimension_scores": {{
    "technical_knowledge":    <0-10>,
    "communication":          <0-10>,
    "problem_solving":        <0-10>,
    "experience_relevance":   <0-10>,
    "behavioural_fit":        <0-10>,
    "confidence":             <0-10>
  }},

  "strengths": [
    "<specific strength with evidence from interview>",
    "<specific strength with evidence from interview>",
    "<specific strength with evidence from interview>"
  ],

  "improvements": [
    "<specific improvement with evidence>",
    "<specific improvement with evidence>",
    "<specific improvement with evidence>"
  ],

  "notable_moments": [
    {{
      "moment": "<quote or paraphrase from candidate>",
      "assessment": "<why this was notable — good or bad>"
    }}
  ],

  "topics_covered": ["<topic1>", "<topic2>"],
  "topics_missed":  ["<topic that should have been covered but wasn't>"],

  "detailed_feedback": "<paragraph of detailed, specific, actionable feedback>"
}}
"""

    for attempt in range(3):
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,
            )
            content = response.choices[0].message.content
            print(f"\n=== FINAL EVALUATION (Attempt {attempt+1}) ===\n", content)
            
            if not content or not content.strip():
                print("WARNING: LLM returned empty response for evaluation")
                raise ValueError("Empty response from LLM")
                
            return _clean_json(content)
        except Exception as e:
            print(f"Error in evaluate_full_interview (Attempt {attempt+1}): {e}")
            if attempt < 2:
                time.sleep(1)
            else:
                print("Max attempts reached. Returning FALLBACK_EVALUATION")
                return FALLBACK_EVALUATION
