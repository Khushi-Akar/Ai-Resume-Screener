import os
import sys
import time
import requests
from dotenv import load_dotenv
from openai import OpenAI

backend_path = r"d:\Projects\ai-resume-screener\backend"
sys.path.append(backend_path)
load_dotenv(dotenv_path=os.path.join(backend_path, ".env"))

api_key = os.getenv("OPENROUTER_API_KEY")
client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=api_key
)

# Prompts definitions
reasoning_prompt = """
You are a logical reasoning and quantitative aptitude test creator.
Generate exactly 6 logical reasoning multiple-choice questions (MCQs) of a mix of easy, medium, and hard difficulty.
Include number series, pattern recognition, syllogisms, and analogies.
Set question_type to "mcq". options must be a list of 4 choices (A B C D).

CRITICAL CONCISENESS RULE: Keep all questions and explanations extremely brief. The explanation MUST be at most 1 short sentence. Ensure the JSON is compact.

Return exactly a JSON array where each element has:
- "question_text": "The reasoning question statement."
- "category": "reasoning"
- "difficulty": "easy" | "medium" | "hard"
- "question_type": "mcq"
- "options": ["A) ...", "B) ...", "C) ...", "D) ..."]
- "correct_answer": "A" | "B" | "C" | "D"
- "explanation": "Logical step-by-step reasoning why that choice is correct."
- "time_limit": 60
"""

tech_prompt = """
You are a technical interviewer specializing in Software Engineer.
Generate exactly 8 technical questions of a mix of easy, medium, and hard difficulty based on this job description:
"Looking for a Python developer with FastAPI and SQL experience."
And matching candidate's resume keywords:
"Python, FastAPI, SQL, REST API, SQLite"

The questions must be role-specific for Software Engineer:
- If job is ML/AI: questions about model evaluation, overfitting, CNN, transformers, feature engineering.
- If job is software engineer: questions about system design, complexity, OOP, databases, REST APIs.
- If job is data analyst: questions about SQL, statistics, visualization, Excel, pandas.
- If job is frontend: questions about React, CSS, JavaScript, performance, accessibility.

Mix of MCQ (question_type="mcq" with 4 options A B C D and single-letter correct_answer) and text questions (question_type="text" with options=null and correct_answer = reference answer description).
Set time_limit to 60 for MCQ and 120 for text.

CRITICAL CONCISENESS RULE: Keep all question texts, options, reference solutions, and explanations as short as possible. The explanation MUST be at most 1 short sentence. This is required so the JSON fits in the token budget. Do not include verbose descriptions.

Return exactly a JSON array where each element has:
- "question_text": "The technical question statement."
- "category": "technical"
- "difficulty": "easy" | "medium" | "hard"
- "question_type": "mcq" | "text"
- "options": ["A) ...", "B) ...", "C) ...", "D) ..."] or null (for text)
- "correct_answer": "A" | "B" | "C" | "D" or "Reference answer text"
- "explanation": "Detailed explanation of correct answer."
- "time_limit": 60 or 120
"""

def fetch_generation_details(gen_id):
    headers = {
        "Authorization": f"Bearer {api_key}"
    }
    url = f"https://openrouter.ai/api/v1/generation?id={gen_id}"
    try:
        response = requests.get(url, headers=headers)
        if response.status_code == 200:
            return response.json()
        else:
            return f"Error: HTTP {response.status_code} ({response.text})"
    except Exception as e:
        return f"Error fetching details: {e}"

def make_call(prompt_name, prompt):
    print(f"\n--- Making live call for: {prompt_name} ---")
    start_time = time.time()
    try:
        response = client.chat.completions.create(
            model="openrouter/free",
            messages=[
                {"role": "system", "content": "You are a helpful assistant that outputs only raw, valid JSON arrays matching the requested format."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.7,
            max_tokens=4000,
            timeout=180.0
        )
        elapsed = time.time() - start_time
        gen_id = getattr(response, "id", None)
        
        print(f"Call Finished. Latency: {elapsed:.2f}s")
        print(f"Generation ID (from response.id): {gen_id}")
        
        # Get usage stats
        prompt_tokens = response.usage.prompt_tokens if hasattr(response, "usage") else "N/A"
        completion_tokens = response.usage.completion_tokens if hasattr(response, "usage") else "N/A"
        print(f"Usage: Prompt Tokens = {prompt_tokens}, Completion Tokens = {completion_tokens}")
        
        if gen_id:
            print("Querying generation stats from OpenRouter API...")
            details = fetch_generation_details(gen_id)
            print("Generation Details:")
            import pprint
            pprint.pprint(details)
        else:
            print("Warning: No generation ID available.")
            
    except Exception as e:
        print(f"Call failed for {prompt_name}: {e}")

if __name__ == "__main__":
    make_call("Quiz Reasoning Category Prompt", reasoning_prompt)
    make_call("Quiz Technical Category Prompt", tech_prompt)
