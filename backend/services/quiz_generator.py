import asyncio
import openai
from typing import Optional, List
from services.llm_service import client, MODEL, _call_openrouter_api, DailyQuotaExceededError, _clean_json_response
import json
import time
import logging
import re

logger = logging.getLogger("quiz_generator")


def extract_complete_questions_from_truncated(text: str) -> list:
    if not isinstance(text, str):
        return []
    start_arr = text.find('"questions"')
    if start_arr == -1:
        start_arr = text.find('[')
    else:
        start_arr = text.find('[', start_arr)
        
    if start_arr == -1:
        return []
        
    idx = start_arr + 1
    questions = []
    n = len(text)
    
    while idx < n:
        start_obj = text.find('{', idx)
        if start_obj == -1:
            break
            
        brace_count = 1
        scan_idx = start_obj + 1
        in_string = False
        escaped = False
        
        while scan_idx < n and brace_count > 0:
            char = text[scan_idx]
            if escaped:
                escaped = False
            elif char == '\\':
                escaped = True
            elif char == '"':
                in_string = not in_string
            elif not in_string:
                if char == '{':
                    brace_count += 1
                elif char == '}':
                    brace_count -= 1
            scan_idx += 1
            
        if brace_count == 0:
            obj_str = text[start_obj:scan_idx]
            try:
                import json_repair
                parsed_obj = json_repair.repair_json(obj_str, return_objects=True)
            except Exception:
                try:
                    parsed_obj = json.loads(obj_str)
                except Exception:
                    parsed_obj = None
                    
            if isinstance(parsed_obj, dict) and "question_text" in parsed_obj:
                questions.append(parsed_obj)
            idx = scan_idx
        else:
            break
            
    return questions


def _is_low_quality_question(q: dict) -> bool:
    """Detect lazy/placeholder LLM output that passes basic non-empty validation
    but isn't a real question (e.g. 'Write a function to ...', 'def solve(arr): pass')."""
    text = q.get("question_text", "") or ""
    answer = str(q.get("correct_answer", "") or "")

    # Check for odd number of triple backticks (unclosed code fences)
    if text.count('```') % 2 != 0:
        return True

    # Check for malformed code fences (e.g. followed by space, or capital letter, or other non-language chars)
    if re.search(r'```[^a-z0-9\+\#\-\_\/\n\r]', text):
        return True

    if re.search(r'\.\.\.\s*(\n|```|$)', text) or text.rstrip().endswith('...'):
        return True

    # For MCQ questions, the correct answer is a single letter (A, B, C, D)
    is_mcq = q.get("question_type") == "mcq" or q.get("category") == "reasoning" or q.get("topic") in ["DSA", "OOP", "DBMS", "OS", "CN", "Aptitude", "System Design"]
    is_mcq_letter = answer.strip().upper() in ["A", "B", "C", "D"]

    prose_only = re.sub(r'```.*?```', '', text, flags=re.DOTALL).strip()
    
    # MCQ questions can have shorter question statements than coding questions
    min_len = 15 if (is_mcq or is_mcq_letter) else 60
    if len(prose_only) < min_len:
        return True

    placeholder_patterns = [
        r'\bdef\s+solve\s*\(\s*arr\s*\)\s*:\s*\n?\s*pass\b',
        r'\bdef\s+func\s*\(',
        r'\bdef\s+function\s*\(',
    ]
    if any(re.search(p, text, re.IGNORECASE) for p in placeholder_patterns):
        return True

    # Only enforce minimum answer length for coding/text questions (not MCQs)
    if not is_mcq and not is_mcq_letter and len(answer.strip()) < 5:
        return True

    return False


def detect_role(job_description: str) -> str:
    jd_lower = job_description.lower() if job_description else ""
    if any(k in jd_lower for k in ['ml', 'machine learning', 'ai', 'artificial intelligence', 'nlp', 'vision', 'transformer', 'deep learning']):
        return "ML Engineer"
    elif any(k in jd_lower for k in ['data analyst', 'analyst', 'statistics', 'pandas', 'tableau', 'sql analyst', 'data analysis']):
        return "Data Analyst"
    elif any(k in jd_lower for k in ['frontend', 'react', 'css', 'javascript', 'html', 'vue', 'angular', 'web']):
        return "Frontend Developer"
    else:
        return "Software Engineer"

async def _generate_single_category(
    category_name: str,
    target_count: int,
    prompt: str,
    difficulty: str = None
) -> tuple[str, list]:
    if target_count <= 0:
        return category_name, []
        
    generated_qs = []
    content = None
    
    async def make_api_call_with_retry():
        nonlocal content
        try:
            response = await asyncio.to_thread(
                _call_openrouter_api,
                messages=[
                    {"role": "system", "content": "You are a helpful assistant that outputs only raw, valid JSON objects matching the requested format."},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.7,
                timeout=60.0,
                max_tokens=4000,
                response_format={"type": "json_object"}
            )
            content = response.choices[0].message.content if (response.choices and response.choices[0].message) else None
            return content
        except Exception as e:
            is_timeout_or_connection = (
                isinstance(e, (openai.APITimeoutError, openai.APIConnectionError)) or
                "timeout" in str(e).lower() or
                "timed out" in str(e).lower() or
                "connection" in str(e).lower() or
                "connect" in str(e).lower()
            )
            
            is_daily_limit = (
                isinstance(e, DailyQuotaExceededError) or
                (isinstance(e, openai.RateLimitError) and ("per-day" in str(e).lower() or "per day" in str(e).lower() or "daily" in str(e).lower()))
            )
            
            if is_timeout_or_connection and not is_daily_limit:
                logger.warning(f"Timeout or connection error on {category_name} generation: {e}. Retrying once in 2 seconds...")
                await asyncio.sleep(2.0)
                response = await asyncio.to_thread(
                    _call_openrouter_api,
                    messages=[
                        {"role": "system", "content": "You are a helpful assistant that outputs only raw, valid JSON objects matching the requested format."},
                        {"role": "user", "content": prompt}
                    ],
                    temperature=0.7,
                    timeout=60.0,
                    max_tokens=4000,
                    response_format={"type": "json_object"}
                )
                content = response.choices[0].message.content if (response.choices and response.choices[0].message) else None
                return content
            else:
                raise e

    try:
        content = await make_api_call_with_retry()
        parsed_data = _clean_json_response(content)
        if isinstance(parsed_data, dict) and "questions" in parsed_data:
            generated_qs = parsed_data["questions"]
        elif isinstance(parsed_data, list):
            generated_qs = parsed_data
        else:
            generated_qs = []
            
        if not isinstance(generated_qs, list) or len(generated_qs) == 0:
            raise ValueError(f"LLM response for {category_name} did not contain a valid non-empty list of questions")
            
    except Exception as e:
        is_daily_limit = (
            isinstance(e, DailyQuotaExceededError) or
            (isinstance(e, openai.RateLimitError) and ("per-day" in str(e).lower() or "per day" in str(e).lower() or "daily" in str(e).lower())) or
            "daily" in str(e).lower() or
            "quota" in str(e).lower() or
            "limit reached" in str(e).lower()
        )
        if is_daily_limit:
            raise e
            
        if content and isinstance(content, str) and content.strip():
            safe_content = repr(content).encode('ascii', errors='replace').decode('ascii')
            logger.warning(f"Category '{category_name}' generation failed: {e}. Attempting partial extraction from raw response.")
            try:
                extracted_qs = extract_complete_questions_from_truncated(content)
                if extracted_qs:
                    validated_qs = []
                    for q in extracted_qs:
                        if (
                            isinstance(q, dict)
                            and isinstance(q.get("question_text"), str)
                            and q.get("question_text").strip()
                            and q.get("correct_answer") is not None
                            and str(q.get("correct_answer")).strip()
                            and not _is_low_quality_question(q)
                        ):
                            validated_qs.append(q)
                        else:
                            logger.warning(
                                f"Rejected low-quality/placeholder question for category '{category_name}': "
                                f"{q.get('question_text', '')[:80]!r}"
                            )
                    generated_qs = validated_qs
                    logger.info(f"Successfully extracted {len(generated_qs)} valid complete questions from truncated response for {category_name}.")
            except Exception as pe:
                logger.warning(f"Partial extraction failed for {category_name}: {pe}")
        else:
            logger.warning(f"Category '{category_name}' generation failed: {e}. No response received.")
            
    valid_qs = []
    for q in generated_qs:
        if not isinstance(q, dict):
            continue
            
        # Validate question format and quality
        if not (
            isinstance(q.get("question_text"), str)
            and q.get("question_text").strip()
            and q.get("correct_answer") is not None
            and str(q.get("correct_answer")).strip()
            and not _is_low_quality_question(q)
        ):
            logger.warning(
                f"Rejected low-quality/placeholder question for category '{category_name}': "
                f"{q.get('question_text', '')[:80]!r}"
            )
            continue
            
        q['category'] = category_name
        
        if category_name == 'dsa':
            q['question_type'] = 'text'
            q['options'] = None
            q['time_limit'] = 120
        elif category_name == 'reasoning':
            q['question_type'] = 'mcq'
            q['time_limit'] = 60
        else: # technical
            if q.get('question_type') == 'mcq':
                q['time_limit'] = 60
            else:
                q['question_type'] = 'text'
                q['time_limit'] = 120
                q['options'] = None
                
        if difficulty:
            q['difficulty'] = difficulty
        else:
            if q.get('difficulty') not in ['easy', 'medium', 'hard']:
                q['difficulty'] = 'medium'
            
        valid_qs.append(q)
        
    if category_name == 'technical' and len(valid_qs) > 0:
        mcq_count = sum(1 for q in valid_qs if q.get('question_type') == 'mcq')
        mcq_percentage = (mcq_count / len(valid_qs)) * 100
        if mcq_percentage < 60.0:
            logger.warning(
                f"Technical category returned only {mcq_percentage:.1f}% MCQ questions ({mcq_count}/{len(valid_qs)}), expected >=60%"
            )
            
    return category_name, valid_qs[:target_count]

async def generate_quiz_questions(
    job_description: str,
    resume_text: str,
    count: int = 20,
    category: str = None,
    difficulty: str = None
) -> tuple[list, str]:
    """
    Generates quiz questions.
    If category is specified, generates exactly `count` questions of that category.
    Otherwise, generates a mixed quiz (6 DSA, 6 logical reasoning, 8 role-specific technical).
    Returns (questions_list, detected_role_name)
    """
    detected_role = detect_role(job_description)
    questions = []

    # Calculate targets for single consolidated run or single category run
    dsa_target = count if category == 'dsa' else (6 if category is None else 0)
    reasoning_target = count if category == 'reasoning' else (6 if category is None else 0)
    tech_target = count if category == 'technical' else (8 if category is None else 0)

    # 1. DSA Prompt
    dsa_prompt = f"""
You are an expert test creator.
Create a comprehensive test of exactly {dsa_target} questions based on:
- Job Description: "{job_description}"
- Candidate Resume keywords: "{resume_text}"

Generate EXACTLY the following questions:
- {dsa_target} Data Structures and Algorithms (DSA) coding questions. These must have category="dsa", question_type="text", options=null, and correct_answer as reference Python code. The question_text must include a brief Python starter template in markdown (e.g. ```python\\ndef ...\\n    pass\\n```).
- Do NOT use generic placeholder function signatures such as def solve(arr): pass, and do NOT truncate the question text with an ellipsis (...). Every question must be fully written out with a complete, specific problem description.

Difficulty target: {difficulty or "a mix of easy, medium, and hard difficulty"}.

CRITICAL CONCISENESS & OUTPUT LIMIT RULES:
- Keep all question_text, options, correct_answer, and explanation as brief as possible.
- For DSA: Keep the question_text starter template under 3 lines. The correct_answer must contain ONLY a concise 1-3 line Python solution.
- The explanation MUST be a single short sentence under 10 words.
- This is strictly required to prevent output token limit truncation.

STRICT FORMATTING RULE:
- You must respond with ONLY the raw JSON object.
- Output compact minified JSON with no unnecessary whitespace, newlines, or indentation between JSON tokens (only \\n allowed inside actual string values like code snippets, not as JSON formatting). Do not pretty-print or indent the JSON structure itself.
- Do not include any reasoning, explanation, planning, markdown blocks, or commentary before or after the JSON.
- Your first character must be '{{' and your last character must be '}}'.

Return JSON in this format:

{{
  "questions": [
    {{
      "question_text": "The question statement.",
      "category": "dsa",
      "difficulty": "easy" | "medium" | "hard",
      "question_type": "text",
      "options": null,
      "correct_answer": "Concise solution code (1-3 lines for DSA)",
      "explanation": "Short single sentence under 10 words.",
      "time_limit": 120
    }}
  ]
}}
"""

    # 2. Reasoning Prompt
    reasoning_prompt = f"""
You are an expert test creator.
Create a comprehensive test of exactly {reasoning_target} questions based on:
- Job Description: "{job_description}"
- Candidate Resume keywords: "{resume_text}"

Generate EXACTLY the following questions:
- {reasoning_target} Logical Reasoning multiple-choice questions (MCQs). These must have category="reasoning", question_type="mcq", options as a list of 4 choices (A B C D), and correct_answer as the letter of the correct choice (A, B, C, or D).

Difficulty target: {difficulty or "a mix of easy, medium, and hard difficulty"}.

CRITICAL CONCISENESS & OUTPUT LIMIT RULES:
- Keep all question_text, options, correct_answer, and explanation as brief as possible.
- The explanation MUST be a single short sentence under 10 words.
- This is strictly required to prevent output token limit truncation.

STRICT FORMATTING RULE:
- You must respond with ONLY the raw JSON object.
- Output compact minified JSON with no unnecessary whitespace, newlines, or indentation between JSON tokens (only \\n allowed inside actual string values like code snippets, not as JSON formatting). Do not pretty-print or indent the JSON structure itself.
- Do not include any reasoning, explanation, planning, markdown blocks, or commentary before or after the JSON.
- Your first character must be '{{' and your last character must be '}}'.

Return JSON in this format:

{{
  "questions": [
    {{
      "question_text": "The question statement.",
      "category": "reasoning",
      "difficulty": "easy" | "medium" | "hard",
      "question_type": "mcq",
      "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
      "correct_answer": "A" | "B" | "C" | "D",
      "explanation": "Short single sentence under 10 words.",
      "time_limit": 60
    }}
  ]
}}
"""

    # 3. Technical Prompt
    tech_prompt = f"""
You are an expert test creator.
Create a comprehensive test of exactly {tech_target} questions based on:
- Job Description: "{job_description}"
- Candidate Resume keywords: "{resume_text}"

Generate EXACTLY the following questions:
- {tech_target} Technical questions specific to the role of {detected_role}, based on the job description "{job_description}" and matching resume keywords "{resume_text}". These must have category="technical". You MUST make at least 60% of these technical questions multiple-choice (question_type="mcq" with exactly 4 options and single-letter correct_answer like A/B/C/D), and the remaining questions must be free-text (question_type="text", options=null, and correct_answer as a reference explanation). For example, if generating 8 questions, at least 5 must be MCQ and at most 3 must be text.

Difficulty target: {difficulty or "a mix of easy, medium, and hard difficulty"}.

CRITICAL CONCISENESS & OUTPUT LIMIT RULES:
- Keep all question_text, options, correct_answer, and explanation as brief as possible.
- The explanation MUST be a single short sentence under 10 words.
- This is strictly required to prevent output token limit truncation.

STRICT FORMATTING RULE:
- You must respond with ONLY the raw JSON object.
- Output compact minified JSON with no unnecessary whitespace, newlines, or indentation between JSON tokens (only \\n allowed inside actual string values like code snippets, not as JSON formatting). Do not pretty-print or indent the JSON structure itself.
- Do not include any reasoning, explanation, planning, markdown blocks, or commentary before or after the JSON.
- Your first character must be '{{' and your last character must be '}}'.

Return JSON in this format:

{{
  "questions": [
    {{
      "question_text": "The question statement.",
      "category": "technical",
      "difficulty": "easy" | "medium" | "hard",
      "question_type": "mcq" | "text",
      "options": ["A) ...", "B) ...", "C) ...", "D) ..."] or null,
      "correct_answer": "Letter (A/B/C/D) or short explanation",
      "explanation": "Short single sentence under 10 words.",
      "time_limit": 60 or 120
    }}
  ]
}}
"""

    task_objects = []
    if dsa_target > 0:
        task_objects.append(asyncio.create_task(_generate_single_category('dsa', dsa_target, dsa_prompt, difficulty)))
    if reasoning_target > 0:
        task_objects.append(asyncio.create_task(_generate_single_category('reasoning', reasoning_target, reasoning_prompt, difficulty)))
    if tech_target > 0:
        task_objects.append(asyncio.create_task(_generate_single_category('technical', tech_target, tech_prompt, difficulty)))

    category_results = {}
    if task_objects:
        try:
            for coro in asyncio.as_completed(task_objects):
                cat, res_qs = await coro
                category_results[cat] = res_qs
        except Exception as e:
            logger.error(f"Error during concurrent quiz generation: {e}. Cancelling pending tasks.")
            for t in task_objects:
                if not t.done():
                    t.cancel()
            raise e

    for cat in ['dsa', 'reasoning', 'technical']:
        res_qs = category_results.get(cat, [])
        questions.extend(res_qs)

    # 4. Fill in fallbacks if any list is short or if LLM failed
    if dsa_target > 0:
        dsa_count = sum(1 for q in questions if q['category'] == 'dsa')
        if dsa_count < dsa_target:
            dsa_fallbacks = [
                {
                    "question_text": "Given an array of integers `nums` and an integer `target`, return indices of the two numbers such that they add up to `target`.\n\n```python\ndef two_sum(nums, target):\n    # Write your code here\n    pass\n```",
                    "category": "dsa",
                    "difficulty": "easy",
                    "question_type": "text",
                    "options": None,
                    "correct_answer": "def two_sum(nums, target):\n    seen = {}\n    for i, num in enumerate(nums):\n        diff = target - num\n        if diff in seen:\n            return [seen[diff], i]\n        seen[num] = i\n    return []",
                    "explanation": "Use a hash map to store visited numbers. Time: O(N), Space: O(N).",
                    "time_limit": 120
                },
                {
                    "question_text": "Write a function `reverse_list(head)` that reverses a singly linked list in-place and returns the new head.\n\n```python\ndef reverse_list(head):\n    # Write your code here\n    pass\n```",
                    "category": "dsa",
                    "difficulty": "easy",
                    "question_type": "text",
                    "options": None,
                    "correct_answer": "def reverse_list(head):\n    prev = None\n    curr = head\n    while curr:\n        nxt = curr.next\n        curr.next = prev\n        prev = curr\n        curr = nxt\n    return prev",
                    "explanation": "Reverse references node by node iteratively in O(N) time and O(1) space.",
                    "time_limit": 120
                },
                {
                    "question_text": "Given a sorted array of integers, write a function `binary_search(arr, target)` that returns the index of `target` or -1.\n\n```python\ndef binary_search(arr, target):\n    # Write your code here\n    pass\n```",
                    "category": "dsa",
                    "difficulty": "easy",
                    "question_type": "text",
                    "options": None,
                    "correct_answer": "def binary_search(arr, target):\n    low, high = 0, len(arr) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if arr[mid] == target:\n            return mid\n        elif arr[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1",
                    "explanation": "Divide and conquer search halves search space each step. Time: O(log N), Space: O(1).",
                    "time_limit": 120
                },
                {
                    "question_text": "Given two strings `s` and `t`, return `True` if `t` is an anagram of `s`, and `False` otherwise.\n\n```python\ndef is_anagram(s, t):\n    # Write your code here\n    pass\n```",
                    "category": "dsa",
                    "difficulty": "easy",
                    "question_type": "text",
                    "options": None,
                    "correct_answer": "def is_anagram(s, t):\n    return sorted(s) == sorted(t)",
                    "explanation": "Sorted representation of anagrams must be identical. Time: O(N log N) due to sorting, Space: O(N).",
                    "time_limit": 120
                },
                {
                    "question_text": "Write a function `merge_arrays(arr1, arr2)` that merges two sorted arrays into a single sorted array.\n\n```python\ndef merge_arrays(arr1, arr2):\n    # Write your code here\n    pass\n```",
                    "category": "dsa",
                    "difficulty": "medium",
                    "question_type": "text",
                    "options": None,
                    "correct_answer": "def merge_arrays(arr1, arr2):\n    res = []\n    i = j = 0\n    while i < len(arr1) and j < len(arr2):\n        if arr1[i] < arr2[j]:\n            res.append(arr1[i])\n            i += 1\n        else:\n            res.append(arr2[j])\n            j += 1\n    res.extend(arr1[i:])\n    res.extend(arr2[j:])\n    return res",
                    "explanation": "Use two pointers to build the sorted array. Time: O(N+M), Space: O(N+M).",
                    "time_limit": 120
                },
                {
                    "question_text": "Write a function `fibonacci(n)` that returns the n-th Fibonacci number using dynamic programming.\n\n```python\ndef fibonacci(n):\n    # Write your code here\n    pass\n```",
                    "category": "dsa",
                    "difficulty": "medium",
                    "question_type": "text",
                    "options": None,
                    "correct_answer": "def fibonacci(n):\n    if n <= 1: return n\n    dp = [0] * (n + 1)\n    dp[1] = 1\n    for i in range(2, n + 1):\n        dp[i] = dp[i-1] + dp[i-2]\n    return dp[n]",
                    "explanation": "Iterative tabulation avoids recursion overhead. Time: O(N), Space: O(N).",
                    "time_limit": 120
                }
            ]
            needed = dsa_target - dsa_count
            for fb in dsa_fallbacks[:needed]:
                if difficulty:
                    fb['difficulty'] = difficulty
                questions.append(fb)

    if reasoning_target > 0:
        reasoning_count = sum(1 for q in questions if q['category'] == 'reasoning')
        if reasoning_count < reasoning_target:
            reasoning_fallbacks = [
                {
                    "question_text": "Look at this series: 2, 4, 8, 16, ... What number should come next?",
                    "category": "reasoning",
                    "difficulty": "easy",
                    "question_type": "mcq",
                    "options": ["A) 24", "B) 28", "C) 32", "D) 36"],
                    "correct_answer": "C",
                    "explanation": "This is a simple geometric sequence where each term is multiplied by 2. 16 * 2 is 32.",
                    "time_limit": 60
                },
                {
                    "question_text": "Cup is to Coffee as Bowl is to ...",
                    "category": "reasoning",
                    "difficulty": "easy",
                    "question_type": "mcq",
                    "options": ["A) Soup", "B) Spoon", "C) Food", "D) Dish"],
                    "correct_answer": "A",
                    "explanation": "A cup is used to hold coffee, and a bowl is used to hold soup.",
                    "time_limit": 60
                },
                {
                    "question_text": "Look at this series: 10, 9, 8, 7, ... What number should come next?",
                    "category": "reasoning",
                    "difficulty": "easy",
                    "question_type": "mcq",
                    "options": ["A) 5", "B) 6", "C) 7", "D) 4"],
                    "correct_answer": "B",
                    "explanation": "This is an arithmetic progression decreasing by 1 each step. 7 - 1 is 6.",
                    "time_limit": 60
                },
                {
                    "question_text": "Book is to Read as Fork is to ...",
                    "category": "reasoning",
                    "difficulty": "easy",
                    "question_type": "mcq",
                    "options": ["A) Write", "B) Spoon", "C) Plate", "D) Eat"],
                    "correct_answer": "D",
                    "explanation": "You read a book, and you eat with a fork.",
                    "time_limit": 60
                },
                {
                    "question_text": "Complete the sequence: A, C, E, G, ...",
                    "category": "reasoning",
                    "difficulty": "easy",
                    "question_type": "mcq",
                    "options": ["A) H", "B) J", "C) I", "D) K"],
                    "correct_answer": "C",
                    "explanation": "The sequence skips one alphabet index: A (+2) C (+2) E (+2) G (+2) I.",
                    "time_limit": 60
                },
                {
                    "question_text": "Syllogism: All cats are animals. All animals have hearts. Therefore, all cats have hearts.",
                    "category": "reasoning",
                    "difficulty": "medium",
                    "question_type": "mcq",
                    "options": ["A) Statement is True", "B) Statement is False", "C) Statement is invalid", "D) Insufficient data"],
                    "correct_answer": "A",
                    "explanation": "By logical transitivity, since cats are a subset of animals, they inherit all properties of animals.",
                    "time_limit": 60
                }
            ]
            needed = reasoning_target - reasoning_count
            for fb in reasoning_fallbacks[:needed]:
                if difficulty:
                    fb['difficulty'] = difficulty
                questions.append(fb)

    if tech_target > 0:
        tech_count = sum(1 for q in questions if q['category'] == 'technical')
        if tech_count < tech_target:
            role_fallbacks = {
                "ML Engineer": [
                    {
                        "question_text": "What is the primary purpose of regularization in machine learning models?",
                        "category": "technical", "difficulty": "medium", "question_type": "mcq",
                        "options": ["A) Increase training speed", "B) Prevent overfitting", "C) Avoid underfitting", "D) Enable parallel training"],
                        "correct_answer": "B", "explanation": "Regularization penalizes complex coefficients to prevent the model from overfitting the noise in the training data.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "Which of the following is commonly used for evaluating classifier models with highly imbalanced datasets?",
                        "category": "technical", "difficulty": "medium", "question_type": "mcq",
                        "options": ["A) Accuracy Score", "B) Mean Squared Error", "C) Precision-Recall AUC (PR-AUC)", "D) R-squared Value"],
                        "correct_answer": "C", "explanation": "PR-AUC focuses on positive class performance, making it highly descriptive for imbalanced data.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "Explain the difference between L1 and L2 regularization.",
                        "category": "technical", "difficulty": "medium", "question_type": "text", "options": None,
                        "correct_answer": "L1 (Lasso) adds absolute value of weights to penalty, pushing weights to absolute 0 (sparsity). L2 (Ridge) adds squared weights to penalty, reducing weights but keeping them non-zero.",
                        "explanation": "L1 performs feature selection through sparsity. L2 scales weights evenly.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "What does a Transformer self-attention block calculate?",
                        "category": "technical", "difficulty": "hard", "question_type": "text", "options": None,
                        "correct_answer": "Calculates query, key, and value dot-product matrices: softmax(QK^T / sqrt(d_k))V to weight token interactions dynamically.",
                        "explanation": "Self-attention scores link all token pairs globally regardless of their proximity.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "Which layer in a CNN is responsible for reducing spatial resolution?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) Convolutional Layer", "B) Pooling Layer", "C) Fully Connected Layer", "D) Batch Normalization"],
                        "correct_answer": "B", "explanation": "Pooling layers (like Max Pooling) downsample spatial grids to reduce compute and parameter counts.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "What activation function is used in the output layer for binary classification?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) Softmax", "B) Relu", "C) Sigmoid", "D) Tanh"],
                        "correct_answer": "C", "explanation": "Sigmoid bounds outputs between 0 and 1, matching probability bounds for binary classes.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "Define data leakage and how to prevent it.",
                        "category": "technical", "difficulty": "hard", "question_type": "text", "options": None,
                        "correct_answer": "Data leakage occurs when information from outside the training dataset is used to create the model (e.g. standard scaling before splitting). Avoid it by splitting first, then scaling.",
                        "explanation": "Preventing data leakage ensures cross-validation accuracy reflects production scenarios.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "What is overfitting and how do you diagnose it?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) Training loss is high, test loss is low", "B) Training loss is low, test loss is high", "C) Both losses are equal", "D) Test loss decreases below zero"],
                        "correct_answer": "B", "explanation": "Overfitting is characterized by excellent performance on training data but poor generalization on test data.",
                        "time_limit": 60
                    }
                ],
                "Data Analyst": [
                    {
                        "question_text": "Which SQL statement is used to remove duplicate rows from a query result set?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) UNIQUE", "B) DISTINCT", "C) GROUP BY ALL", "D) EXCLUDE DUPLICATE"],
                        "correct_answer": "B", "explanation": "DISTINCT filters the select statement to yield only unique row records.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "What is the difference between INNER JOIN and LEFT JOIN in SQL?",
                        "category": "technical", "difficulty": "easy", "question_type": "text", "options": None,
                        "correct_answer": "INNER JOIN returns matching rows from both tables. LEFT JOIN returns all rows from left table, with matching right table rows, filling nulls if no match exists.",
                        "explanation": "LEFT JOIN preserves all entries from the driving left table.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "In statistics, what represents the value that splits a sorted data set exactly in half?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) Mean", "B) Mode", "C) Median", "D) Standard Deviation"],
                        "correct_answer": "C", "explanation": "The median divides sorted distributions so 50% of items are above and 50% are below.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "What is the difference between correlation and causation?",
                        "category": "technical", "difficulty": "medium", "question_type": "text", "options": None,
                        "correct_answer": "Correlation means two variables move together. Causation implies one variable directly triggers the change in the other. Correlation does not imply causation.",
                        "explanation": "Confounding variables can create false correlation relationships.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "Which pandas function is used to group rows together and apply aggregation?",
                        "category": "technical", "difficulty": "medium", "question_type": "mcq",
                        "options": ["A) aggregate()", "B) groupby()", "C) merge()", "D) join()"],
                        "correct_answer": "B", "explanation": "groupby() creates a GroupBy object which supports aggregation functions like sum() or mean().",
                        "time_limit": 60
                    },
                    {
                        "question_text": "In a box plot, what do the boundaries of the box itself represent?",
                        "category": "technical", "difficulty": "medium", "question_type": "mcq",
                        "options": ["A) Minimum and maximum values", "B) Standard deviations", "C) First and third quartiles (IQR)", "D) Mean and median"],
                        "correct_answer": "C", "explanation": "The box limits represent Q1 (25th percentile) and Q3 (75th percentile), framing the interquartile range.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "What Excel function is used to fetch matching values from a table structured vertically?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) HLOOKUP", "B) VLOOKUP", "C) MATCH", "D) INDEX"],
                        "correct_answer": "B", "explanation": "VLOOKUP searches the first column of a vertical range and returns a value from the specified column index.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "Explain data normalization and why it is useful.",
                        "category": "technical", "difficulty": "hard", "question_type": "text", "options": None,
                        "correct_answer": "Data normalization rescales numeric variables to a uniform range (like 0 to 1). It prevents features with huge scales from dominating distance metrics or weight adjustments.",
                        "explanation": "Scaling ensures equitable feature contribution in algorithms.",
                        "time_limit": 120
                    }
                ],
                "Frontend Developer": [
                    {
                        "question_text": "What hook is used to perform side effects in React function components?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) useState", "B) useContext", "C) useEffect", "D) useMemo"],
                        "correct_answer": "C", "explanation": "useEffect lets you synchronize components with external services, DOM changes, or API calls.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "Which CSS display property allows aligning items inside a flexible container in rows or columns?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) block", "B) inline-block", "C) grid", "D) flex"],
                        "correct_answer": "D", "explanation": "display: flex enables the Flexbox model, supporting space distribution and alignment.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "Explain how the JavaScript Event Loop handles asynchronous tasks.",
                        "category": "technical", "difficulty": "hard", "question_type": "text", "options": None,
                        "correct_answer": "Javascript is single-threaded. Call stack executes sync tasks. Async tasks go to Web APIs. Upon completion, callback is queued in Callback/Microtask Queue. Event loop pushes them to stack when empty.",
                        "explanation": "Event loops allow non-blocking concurrency despite JavaScript's single-threaded call stack.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "What is the primary benefit of using a Virtual DOM in React?",
                        "category": "technical", "difficulty": "medium", "question_type": "mcq",
                        "options": ["A) Access to backend database", "B) Batching DOM updates to minimize repaint cost", "C) Automatically bypassing SSL security", "D) Encrypting user interaction inputs"],
                        "correct_answer": "B", "explanation": "Virtual DOM diffing computes minimal changes needed, grouping operations to avoid costly browser layouts.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "Explain the significance of Semantic HTML elements.",
                        "category": "technical", "difficulty": "medium", "question_type": "text", "options": None,
                        "correct_answer": "Elements like <header>, <article>, and <footer> convey meaning to both browsers and screen readers. They improve SEO and are crucial for accessibility.",
                        "explanation": "Semantic tags structure layout for assistive technologies and web indexing crawlers.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "Which aria attribute is used to announce live, dynamic content updates to screen readers?",
                        "category": "technical", "difficulty": "hard", "question_type": "mcq",
                        "options": ["A) aria-hidden", "B) aria-live", "C) aria-label", "D) aria-describedby"],
                        "correct_answer": "B", "explanation": "aria-live (with values 'polite' or 'assertive') prompts screen readers to announce runtime content changes.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "How do you optimize initial load performance of a heavy React web app?",
                        "category": "technical", "difficulty": "medium", "question_type": "text", "options": None,
                        "correct_answer": "Use code splitting via React.lazy() and Suspense, load resources dynamically, optimize image assets, use CDNs, and enable minification/gzip compressing.",
                        "explanation": "Reducing the initial JS bundle size speeds up time-to-interactive.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "What HTML element is used to link an external CSS stylesheet to a page?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) <script>", "B) <style>", "C) <link>", "D) <href>"],
                        "correct_answer": "C", "explanation": "<link rel='stylesheet' href='...'> imports outer stylesheets into the HTML document scope.",
                        "time_limit": 60
                    }
                ],
                "Software Engineer": [
                    {
                        "question_text": "What is the primary benefit of creating database indexes?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) Reduces overall file storage", "B) Speeds up query selection performance", "C) Protects database from SQL injection", "D) Automates transaction rolling"],
                        "correct_answer": "B", "explanation": "Indexes store pointers to table rows in structured data blocks (like B-Trees) for fast lookups, sacrificing insert speed and storage.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "What does ACID stand for in database transaction management?",
                        "category": "technical", "difficulty": "medium", "question_type": "text", "options": None,
                        "correct_answer": "Atomicity (all or nothing), Consistency (preserves constraints), Isolation (concurrent safe), Durability (persisted on crash).",
                        "explanation": "ACID compliance guarantees database integrity and transaction reliability.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "Which architectural style uses standard HTTP methods like GET, POST, PUT, and DELETE to manage state?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) GraphQL", "B) SOAP", "C) REST", "D) gRPC"],
                        "correct_answer": "C", "explanation": "Representational State Transfer (REST) leverages standard HTTP verbs and status codes to query or modify resources.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "Explain the differences between SQL (Relational) and NoSQL (Document) databases.",
                        "category": "technical", "difficulty": "medium", "question_type": "text", "options": None,
                        "correct_answer": "SQL databases are tabular, schema-strict, relational, and vertically scalable (ACID focus). NoSQL databases are key-value/document-based, schema-less, and scale horizontally.",
                        "explanation": "Choose SQL for structured data integrity. Choose NoSQL for high-write scalable, unstructured document payloads.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "What OOP principle focuses on hiding internal state and requiring all interactions through public methods?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) Inheritance", "B) Polymorphism", "C) Encapsulation", "D) Abstraction"],
                        "correct_answer": "C", "explanation": "Encapsulation bundles data and methods, preventing external code from mutating fields directly.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "What is the time complexity of searching in a balanced Binary Search Tree?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) O(N)", "B) O(N log N)", "C) O(1)", "D) O(log N)"],
                        "correct_answer": "D", "explanation": "Each decision splits search choices in half in a balanced BST, leading to logarithmic search complexity.",
                        "time_limit": 60
                    },
                    {
                        "question_text": "How do microservice architectures differ from monolithic architectures?",
                        "category": "technical", "difficulty": "medium", "question_type": "text", "options": None,
                        "correct_answer": "Monolith runs all services in one single deployable block. Microservices partition application features into separate, isolated deployables communicating over network APIs.",
                        "explanation": "Microservices offer scalable independent deployment but add network latency and operational complexity.",
                        "time_limit": 120
                    },
                    {
                        "question_text": "Which git command is used to record current workspace changes to local repository history?",
                        "category": "technical", "difficulty": "easy", "question_type": "mcq",
                        "options": ["A) git add", "B) git push", "C) git commit", "D) git checkout"],
                        "correct_answer": "C", "explanation": "git commit takes indexed staging files and records a permanent changeset record in local history.",
                        "time_limit": 60
                    }
                ]
            }
            needed = tech_target - tech_count
            role_list = role_fallbacks.get(detected_role, role_fallbacks["Software Engineer"])
            for fb in role_list[:needed]:
                if difficulty:
                    fb['difficulty'] = difficulty
                questions.append(fb)

    # 5. Final validation to ensure correct count
    if category:
        questions = [q for q in questions if q.get('category') == category]
    return questions[:count], detected_role

# =========================
# Subject-Based MCQ Fallbacks
# =========================

dsa_mcq_fallbacks = [
    {
        "question_text": "What is the worst-case time complexity of searching for an element in a balanced Binary Search Tree?",
        "category": "dsa", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) O(1)", "B) O(log N)", "C) O(N)", "D) O(N log N)"],
        "correct_answer": "B", "explanation": "In a balanced BST, search space is halved at each step, yielding logarithmic complexity.",
        "time_limit": 60, "topic": "DSA"
    },
    {
        "question_text": "Which data structure is typically used to implement Breadth-First Search (BFS) on a graph?",
        "category": "dsa", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Stack", "B) Queue", "C) Heap", "D) Tree"],
        "correct_answer": "B", "explanation": "BFS explores nodes level-by-level, which requires a FIFO queue structure.",
        "time_limit": 60, "topic": "DSA"
    },
    {
        "question_text": "What is the average time complexity of Quick Sort?",
        "category": "dsa", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) O(N)", "B) O(N log N)", "C) O(N^2)", "D) O(log N)"],
        "correct_answer": "B", "explanation": "Quick Sort has an average-case time complexity of O(N log N).",
        "time_limit": 60, "topic": "DSA"
    },
    {
        "question_text": "Which of the following data structures has a First-In-First-Out (FIFO) access order?",
        "category": "dsa", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Stack", "B) Array", "C) Queue", "D) Binary Tree"],
        "correct_answer": "C", "explanation": "A queue processes elements in the order they were added (FIFO).",
        "time_limit": 60, "topic": "DSA"
    },
    {
        "question_text": "Which technique resolves collisions in a Hash Table by storing all conflicting elements in a linked list at the same index?",
        "category": "dsa", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) Linear Probing", "B) Quadratic Probing", "C) Chaining", "D) Double Hashing"],
        "correct_answer": "C", "explanation": "Chaining resolves collisions by creating a linked list at each index of the bucket array.",
        "time_limit": 60, "topic": "DSA"
    }
]

oop_mcq_fallbacks = [
    {
        "question_text": "Which object-oriented programming concept refers to grouping data and the methods that operate on that data into a single unit?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Inheritance", "B) Encapsulation", "C) Polymorphism", "D) Abstraction"],
        "correct_answer": "B", "explanation": "Encapsulation groups data and functions together and controls access via visibility modifiers.",
        "time_limit": 60, "topic": "OOP"
    },
    {
        "question_text": "What OOP principle is demonstrated when a subclass provides a specific implementation of a method that is already defined in its superclass?",
        "category": "technical", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) Method Overloading", "B) Method Overriding", "C) Encapsulation", "D) Abstraction"],
        "correct_answer": "B", "explanation": "Method overriding allows a subclass to define a specific version of a superclass method.",
        "time_limit": 60, "topic": "OOP"
    },
    {
        "question_text": "Which OOP concept allows us to write a class template that cannot be instantiated on its own but must be inherited by other classes?",
        "category": "technical", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) Interface", "B) Abstract Class", "C) Concrete Class", "D) Static Class"],
        "correct_answer": "B", "explanation": "An abstract class serves as a blueprint and cannot be instantiated directly.",
        "time_limit": 60, "topic": "OOP"
    },
    {
        "question_text": "What OOP principle focuses on hiding complex implementation details and showing only the essential features of an object?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Encapsulation", "B) Inheritance", "C) Polymorphism", "D) Abstraction"],
        "correct_answer": "D", "explanation": "Abstraction hides background details and only exposes essential interfaces.",
        "time_limit": 60, "topic": "OOP"
    },
    {
        "question_text": "Which concept allows a single function name or operator to exhibit different behaviors depending on the context or arguments passed?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Inheritance", "B) Abstraction", "C) Polymorphism", "D) Encapsulation"],
        "correct_answer": "C", "explanation": "Polymorphism translates to 'many forms' and allows unified interfaces to work with different types.",
        "time_limit": 60, "topic": "OOP"
    }
]

dbms_mcq_fallbacks = [
    {
        "question_text": "In a database management system, what does the 'C' stand for in the ACID properties?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Concurrency", "B) Consistency", "C) Commitment", "D) Complexity"],
        "correct_answer": "B", "explanation": "Consistency ensures that a database transaction transforms it from one valid state to another.",
        "time_limit": 60, "topic": "DBMS"
    },
    {
        "question_text": "Which key uniquely identifies a record in a database table and cannot contain Null values?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Foreign Key", "B) Primary Key", "C) Candidate Key", "D) Alternate Key"],
        "correct_answer": "B", "explanation": "A primary key enforces uniqueness and must not contain null values.",
        "time_limit": 60, "topic": "DBMS"
    },
    {
        "question_text": "Which database normalization form focuses on eliminating transitive functional dependencies?",
        "category": "technical", "difficulty": "hard", "question_type": "mcq",
        "options": ["A) First Normal Form (1NF)", "B) Second Normal Form (2NF)", "C) Third Normal Form (3NF)", "D) Boyce-Codd Normal Form (BCNF)"],
        "correct_answer": "C", "explanation": "3NF requires that all non-key attributes are dependent only on the primary key, eliminating transitive dependencies.",
        "time_limit": 60, "topic": "DBMS"
    },
    {
        "question_text": "Which SQL command is used to delete all rows from a table quickly without logging individual row deletions?",
        "category": "technical", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) DELETE", "B) DROP", "C) TRUNCATE", "D) REMOVE"],
        "correct_answer": "C", "explanation": "TRUNCATE deletes all records and deallocates data pages, which is faster than DELETE.",
        "time_limit": 60, "topic": "DBMS"
    },
    {
        "question_text": "What is a database index used for primarily?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Encrypting sensitive table columns", "B) Speeding up query selection searches", "C) Archiving old transactions", "D) Auditing user modifications"],
        "correct_answer": "B", "explanation": "Indexes store pointers in structures like B-Trees to retrieve table rows rapidly.",
        "time_limit": 60, "topic": "DBMS"
    }
]

os_mcq_fallbacks = [
    {
        "question_text": "Which deadlock condition occurs when a process holds a resource while waiting for another resource held by another process?",
        "category": "technical", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) Mutual Exclusion", "B) Hold and Wait", "C) No Preemption", "D) Circular Wait"],
        "correct_answer": "B", "explanation": "Hold and Wait allows processes to hold resources while waiting for other requested items.",
        "time_limit": 60, "topic": "OS"
    },
    {
        "question_text": "In memory management, what term describes the process of moving inactive memory pages from RAM to secondary storage?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Paging", "B) Swapping", "C) Fragmentation", "D) Allocation"],
        "correct_answer": "B", "explanation": "Swapping copies full processes or pages between RAM and swap space on disk.",
        "time_limit": 60, "topic": "OS"
    },
    {
        "question_text": "Which scheduling algorithm assigns the CPU to the process with the shortest execution time next?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Round Robin", "B) First-Come, First-Served", "C) Shortest Job First", "D) Priority Scheduling"],
        "correct_answer": "C", "explanation": "SJF selects the process with the smallest CPU burst requirement to minimize average wait time.",
        "time_limit": 60, "topic": "OS"
    },
    {
        "question_text": "What does IPC stand for in operating systems?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Internal Process Counter", "B) Inter-Process Communication", "C) Instruction Pipeline Controller", "D) Intel Processor Core"],
        "correct_answer": "B", "explanation": "IPC includes mechanisms (like pipes and message queues) allowing processes to exchange data.",
        "time_limit": 60, "topic": "OS"
    },
    {
        "question_text": "What is the primary function of a semaphore in operating systems?",
        "category": "technical", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) Allocating network sockets", "B) Synchronizing process access to shared resources", "C) Checking for virus definitions", "D) Caching static web files"],
        "correct_answer": "B", "explanation": "Semaphores use integer flags to coordinate mutual exclusion and process synchronization.",
        "time_limit": 60, "topic": "OS"
    }
]

cn_mcq_fallbacks = [
    {
        "question_text": "How many bits are used in an IPv4 address?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) 16 bits", "B) 32 bits", "C) 64 bits", "D) 128 bits"],
        "correct_answer": "B", "explanation": "An IPv4 address contains four octets, totaling 32 bits.",
        "time_limit": 60, "topic": "CN"
    },
    {
        "question_text": "Which OSI layer is responsible for routing data packets across different networks?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Physical Layer", "B) Data Link Layer", "C) Network Layer", "D) Transport Layer"],
        "correct_answer": "C", "explanation": "The Network Layer manages addressing and routes packets across internetwork paths.",
        "time_limit": 60, "topic": "CN"
    },
    {
        "question_text": "What secure protocol encrypts communication between a web client and a server?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) HTTP", "B) FTP", "C) HTTPS", "D) SMTP"],
        "correct_answer": "C", "explanation": "HTTPS runs standard HTTP traffic over SSL/TLS to provide encrypted secure web sessions.",
        "time_limit": 60, "topic": "CN"
    },
    {
        "question_text": "Which service translates human-readable domain names (e.g. google.com) into IP addresses?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) DHCP", "B) DNS", "C) NAT", "D) ARP"],
        "correct_answer": "B", "explanation": "The Domain Name System (DNS) resolves hostnames to network IP addresses.",
        "time_limit": 60, "topic": "CN"
    },
    {
        "question_text": "Which transport layer protocol of the TCP/IP suite is connectionless and does not guarantee packet delivery?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) TCP", "B) UDP", "C) ICMP", "D) IP"],
        "correct_answer": "B", "explanation": "User Datagram Protocol (UDP) is lightweight, connectionless, and has minimal header overhead.",
        "time_limit": 60, "topic": "CN"
    }
]

aptitude_mcq_fallbacks = [
    {
        "question_text": "Look at this series: 36, 34, 30, 28, 24, ... What number should come next?",
        "category": "reasoning", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) 20", "B) 22", "C) 23", "D) 26"],
        "correct_answer": "B", "explanation": "This is an alternating subtraction sequence: -2, -4, -2, -4. 24 - 2 is 22.",
        "time_limit": 60, "topic": "Aptitude"
    },
    {
        "question_text": "If a train runs at 60 km/h, how many meters does it travel in one second?",
        "category": "reasoning", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) 10 meters", "B) 15 meters", "C) 16.67 meters", "D) 20 meters"],
        "correct_answer": "C", "explanation": "Convert km/h to m/s: 60 * (1000 / 3600) = 16.67 m/s.",
        "time_limit": 60, "topic": "Aptitude"
    },
    {
        "question_text": "A father is 4 times as old as his son. In 20 years, he will be twice as old as his son. How old is the son now?",
        "category": "reasoning", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) 5 years", "B) 10 years", "C) 15 years", "D) 12 years"],
        "correct_answer": "B", "explanation": "Let son = x, father = 4x. In 20 yrs: 4x + 20 = 2(x + 20) -> 2x = 20 -> x = 10.",
        "time_limit": 60, "topic": "Aptitude"
    },
    {
        "question_text": "Identify the odd one out of the following options.",
        "category": "reasoning", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Java", "B) Python", "C) HTML", "D) C++"],
        "correct_answer": "C", "explanation": "HTML is a markup language, whereas Java, Python, and C++ are general-purpose programming languages.",
        "time_limit": 60, "topic": "Aptitude"
    },
    {
        "question_text": "A shopkeeper sells an item for $120, making a profit of 20%. What was the original cost price of the item?",
        "category": "reasoning", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) $100", "B) $96", "C) $105", "D) $110"],
        "correct_answer": "A", "explanation": "Cost price = selling price / 1.20 = 120 / 1.2 = 100.",
        "time_limit": 60, "topic": "Aptitude"
    }
]

sys_design_mcq_fallbacks = [
    {
        "question_text": "What is the primary function of a Content Delivery Network (CDN)?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Compiling server-side templates", "B) Caching static assets physically closer to end-users", "C) Checking database indices for fragmentation", "D) Authenticating users via token signatures"],
        "correct_answer": "B", "explanation": "CDNs store copies of static content in edge servers globally to reduce load latency.",
        "time_limit": 60, "topic": "System Design"
    },
    {
        "question_text": "Which mechanism routes incoming request traffic across a pool of backend servers to prevent any single machine from becoming overloaded?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Reverse DNS Lookup", "B) Load Balancer", "C) Web Proxy", "D) Firewall Gateway"],
        "correct_answer": "B", "explanation": "Load balancers distribute work traffic evenly, improving availability and redundancy.",
        "time_limit": 60, "topic": "System Design"
    },
    {
        "question_text": "In system design, what does 'horizontal scaling' refer to?",
        "category": "technical", "difficulty": "easy", "question_type": "mcq",
        "options": ["A) Upgrading existing server hardware with more RAM or CPU power", "B) Adding more machine instances or server nodes to the cluster pool", "C) Normalizing tabular database schemas", "D) Compiling web code bundles"],
        "correct_answer": "B", "explanation": "Horizontal scaling (scaling out) handles load by joining more server nodes to the application pool.",
        "time_limit": 60, "topic": "System Design"
    },
    {
        "question_text": "What is the purpose of database replication?",
        "category": "technical", "difficulty": "medium", "question_type": "mcq",
        "options": ["A) Encrypting backup disk storage", "B) Syncing identical data copies to separate servers to ensure high availability", "C) Automating table normalization", "D) Re-indexing primary keys"],
        "correct_answer": "B", "explanation": "Replication mirrors data onto standby servers, enabling failover and read load-balancing.",
        "time_limit": 60, "topic": "System Design"
    },
    {
        "question_text": "What database partitioning technique divides tables horizontally and stores row subsets across independent database servers?",
        "category": "technical", "difficulty": "hard", "question_type": "mcq",
        "options": ["A) Indexing", "B) Normalization", "C) Sharding", "D) Caching"],
        "correct_answer": "C", "explanation": "Sharding distributes row subsets across multiple independent database nodes to spread compute and storage.",
        "time_limit": 60, "topic": "System Design"
    }
]

subject_fallbacks_map = {
    "DSA": dsa_mcq_fallbacks,
    "OOP": oop_mcq_fallbacks,
    "DBMS": dbms_mcq_fallbacks,
    "OS": os_mcq_fallbacks,
    "CN": cn_mcq_fallbacks,
    "Aptitude": aptitude_mcq_fallbacks,
    "System Design": sys_design_mcq_fallbacks,
}

async def _generate_single_subject_mcq(
    subject_name: str,
    target_count: int,
    job_title: str
) -> tuple[str, list]:
    if target_count <= 0:
        return subject_name, []

    logger.info(f"Starting MCQ generation for subject '{subject_name}' (target count: {target_count}) for role '{job_title}'")

    # Map subject category for database schema consistency
    category_name = "technical"
    if subject_name == "DSA":
        category_name = "dsa"
    elif subject_name == "Aptitude":
        category_name = "reasoning"

    prompt = f"""
You are an expert test creator.
Create a comprehensive multiple-choice test of exactly {target_count} questions based on:
- Subject: "{subject_name}"
- Target Job Title: "{job_title}"

Generate EXACTLY {target_count} multiple-choice questions (MCQs) for the subject "{subject_name}".
Each question must have category="{category_name}", question_type="mcq", options as a list of exactly 4 choices (A, B, C, D), and correct_answer as the letter of the correct choice (A, B, C, or D).
The questions should test knowledge of "{subject_name}" and should be relevant for a candidate applying for the role of "{job_title}".
Do NOT use placeholders or truncation.

Difficulty target: You must provide a balanced mix of easy, medium, and hard difficulty questions (e.g. roughly equal distribution of 'easy', 'medium', and 'hard' values in the 'difficulty' field).

CRITICAL CONCISENESS & OUTPUT LIMIT RULES:
- Keep all question_text, options, correct_answer, and explanation as brief as possible.
- The explanation MUST be a single short sentence under 10 words.
- This is strictly required to prevent output token limit truncation.

STRICT FORMATTING RULE:
- You must respond with ONLY the raw JSON object.
- Output compact minified JSON with no unnecessary whitespace, newlines, or indentation between JSON tokens.
- Do not include any reasoning, explanation, planning, markdown blocks, or commentary before or after the JSON.
- Your first character must be '{{' and your last character must be '}}'.

Return JSON in this format:

{{
  "questions": [
    {{
      "question_text": "The question statement.",
      "category": "{category_name}",
      "difficulty": "easy" | "medium" | "hard",
      "question_type": "mcq",
      "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
      "correct_answer": "A" | "B" | "C" | "D",
      "explanation": "Short single sentence under 10 words.",
      "time_limit": 60
    }}
  ]
}}
"""

    valid_qs = []
    content = None

    async def make_api_call_with_retry(custom_prompt=None):
        nonlocal content
        active_prompt = custom_prompt if custom_prompt is not None else prompt
        try:
            response = await asyncio.to_thread(
                _call_openrouter_api,
                messages=[
                    {"role": "system", "content": "You are a helpful assistant that outputs only raw, valid JSON objects matching the requested format."},
                    {"role": "user", "content": active_prompt}
                ],
                temperature=0.7,
                timeout=60.0,
                max_tokens=4000,
                response_format={"type": "json_object"}
            )
            content = response.choices[0].message.content if (response.choices and response.choices[0].message) else None
            return content
        except Exception as e:
            is_timeout_or_connection = (
                isinstance(e, (openai.APITimeoutError, openai.APIConnectionError)) or
                "timeout" in str(e).lower() or
                "timed out" in str(e).lower() or
                "connection" in str(e).lower() or
                "connect" in str(e).lower()
            )
            is_daily_limit = (
                isinstance(e, DailyQuotaExceededError) or
                (isinstance(e, openai.RateLimitError) and ("per-day" in str(e).lower() or "per day" in str(e).lower() or "daily" in str(e).lower()))
            )
            if is_timeout_or_connection and not is_daily_limit:
                logger.warning(f"Timeout or connection error on subject {subject_name} generation: {e}. Retrying once in 2 seconds...")
                await asyncio.sleep(2.0)
                response = await asyncio.to_thread(
                    _call_openrouter_api,
                    messages=[
                        {"role": "system", "content": "You are a helpful assistant that outputs only raw, valid JSON objects matching the requested format."},
                        {"role": "user", "content": active_prompt}
                    ],
                    temperature=0.7,
                    timeout=60.0,
                    max_tokens=4000,
                    response_format={"type": "json_object"}
                )
                content = response.choices[0].message.content if (response.choices and response.choices[0].message) else None
                return content
            else:
                raise e

    def validate_and_parse_questions(raw_content) -> list:
        parsed_data = _clean_json_response(raw_content)
        if isinstance(parsed_data, dict) and "questions" in parsed_data:
            extracted = parsed_data["questions"]
        elif isinstance(parsed_data, list):
            extracted = parsed_data
        else:
            extracted = []
        
        parsed_qs = []
        for q in extracted:
            if not isinstance(q, dict):
                continue
            is_structure_valid = (
                isinstance(q.get("question_text"), str)
                and q.get("question_text").strip()
                and q.get("correct_answer") is not None
                and str(q.get("correct_answer")).strip()
            )
            if not is_structure_valid or _is_low_quality_question(q):
                continue
            
            q['category'] = category_name
            q['question_type'] = 'mcq'
            q['time_limit'] = 60
            q['topic'] = subject_name
            if q.get('difficulty') not in ['easy', 'medium', 'hard']:
                q['difficulty'] = 'medium'
            parsed_qs.append(q)
        return parsed_qs

    # Attempt 1
    try:
        raw_content = await make_api_call_with_retry()
        valid_qs = validate_and_parse_questions(raw_content)
        logger.info(f"LLM returned {len(valid_qs)} valid questions for subject '{subject_name}' on first attempt")
    except Exception as e:
        logger.warning(f"Subject '{subject_name}' generation failed on first attempt: {e}. Attempting partial extraction.")
        if content and isinstance(content, str) and content.strip():
            try:
                extracted_qs = extract_complete_questions_from_truncated(content)
                for q in extracted_qs:
                    if isinstance(q, dict) and q.get("question_text") and q.get("correct_answer") and not _is_low_quality_question(q):
                        q['category'] = category_name
                        q['question_type'] = 'mcq'
                        q['time_limit'] = 60
                        q['topic'] = subject_name
                        if q.get('difficulty') not in ['easy', 'medium', 'hard']:
                            q['difficulty'] = 'medium'
                        valid_qs.append(q)
                logger.info(f"Partially extracted {len(valid_qs)} valid questions for subject '{subject_name}'")
            except Exception as pe:
                logger.warning(f"Partial extraction failed for subject {subject_name}: {pe}")

    # Retries for dynamic subjects without fallbacks
    if len(valid_qs) < target_count and subject_name not in subject_fallbacks_map:
        for attempt in range(2):
            needed_count = target_count - len(valid_qs)
            logger.info(f"Subject '{subject_name}' has only {len(valid_qs)}/{target_count} questions. Retrying LLM call (attempt {attempt + 1}/2) for {needed_count} more questions.")
            
            retry_prompt = f"""
You are a test creator.
Generate EXACTLY {needed_count} multiple-choice questions (MCQs) on the subject: "{subject_name}" for a "{job_title}" role.

For each question, output:
- question_text: A clear question about "{subject_name}".
- options: Exactly 4 options starting with "A) ", "B) ", "C) ", "D) ".
- correct_answer: The correct letter ("A", "B", "C", or "D").
- explanation: A short sentence under 10 words.

You must respond with ONLY the raw JSON object, without markdown block formatting or extra text.

JSON format:
{{
  "questions": [
    {{
      "question_text": "Question about {subject_name}?",
      "category": "{category_name}",
      "difficulty": "medium",
      "question_type": "mcq",
      "options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],
      "correct_answer": "A",
      "explanation": "Brief explanation.",
      "time_limit": 60
    }}
  ]
}}
"""
            try:
                content = None
                raw_content = await make_api_call_with_retry(custom_prompt=retry_prompt)
                retry_qs = validate_and_parse_questions(raw_content)
                valid_qs.extend(retry_qs)
                logger.info(f"Attempt {attempt + 1} returned {len(retry_qs)} valid questions. Total is now {len(valid_qs)}")
                if len(valid_qs) >= target_count:
                    break
            except Exception as re:
                logger.warning(f"Retry attempt {attempt + 1} for subject '{subject_name}' failed: {re}")
                if content and isinstance(content, str) and content.strip():
                    try:
                        extracted_qs = extract_complete_questions_from_truncated(content)
                        extracted_count = 0
                        for q in extracted_qs:
                            if isinstance(q, dict) and q.get("question_text") and q.get("correct_answer") and not _is_low_quality_question(q):
                                q['category'] = category_name
                                q['question_type'] = 'mcq'
                                q['time_limit'] = 60
                                q['topic'] = subject_name
                                if q.get('difficulty') not in ['easy', 'medium', 'hard']:
                                    q['difficulty'] = 'medium'
                                valid_qs.append(q)
                                extracted_count += 1
                        logger.info(f"Partially extracted {extracted_count} questions on retry attempt {attempt + 1}")
                        if len(valid_qs) >= target_count:
                            break
                    except Exception as pe:
                        logger.warning(f"Partial extraction on retry failed: {pe}")

    return subject_name, valid_qs[:target_count]

async def generate_subject_quiz(
    job_title: str,
    subjects: List[str],
    count: int
) -> tuple[list, str]:
    """
    Generates a subject-based MCQ-only quiz.
    Distributes count questions as evenly as possible across subjects.
    Returns (questions_list, detected_role_name)
    """
    if not subjects:
        logger.warning("generate_subject_quiz called with empty subjects list.")
        return [], job_title

    logger.info(f"Generating subject quiz: Overall target={count}, job_title='{job_title}', subjects={subjects}")

    # Distribute count across subjects as evenly as possible
    base_qty = count // len(subjects)
    remainder = count % len(subjects)
    subject_counts = {}
    for i, sub in enumerate(subjects):
        subject_counts[sub] = base_qty + (1 if i < remainder else 0)

    logger.info(f"Subject distribution plan: {subject_counts}")

    task_objects = []
    for sub, sub_count in subject_counts.items():
        if sub_count > 0:
            task_objects.append(
                asyncio.create_task(_generate_single_subject_mcq(sub, sub_count, job_title))
            )

    subject_results = {}
    if task_objects:
        try:
            for coro in asyncio.as_completed(task_objects):
                sub, res_qs = await coro
                logger.info(f"Received concurrent result: Subject '{sub}' returned {len(res_qs)} validated questions")
                subject_results[sub] = res_qs
        except Exception as e:
            logger.error(f"Error during concurrent subject quiz generation: {e}. Cancelling tasks.")
            for t in task_objects:
                if not t.done():
                    t.cancel()
            raise e

    logger.info("Finished all concurrent subject LLM calls. Aggregating results...")
    questions = []
    for sub in subjects:
        res_qs = subject_results.get(sub, [])
        questions.extend(res_qs)

    # Fallbacks check
    for sub in subjects:
        sub_target = subject_counts[sub]
        sub_qs = [q for q in questions if q.get('topic') == sub]
        sub_count = len(sub_qs)

        if sub_count < sub_target:
            needed = sub_target - sub_count
            logger.warning(f"Subject '{sub}' has {sub_count}/{sub_target} valid questions. Triggering fallback for {needed} questions.")
            fallbacks = subject_fallbacks_map.get(sub, [])
            if fallbacks:
                for i in range(needed):
                    fb = fallbacks[i % len(fallbacks)]
                    fb_copy = fb.copy()
                    fb_copy['topic'] = sub
                    questions.append(fb_copy)
            else:
                logger.warning(f"No custom fallbacks defined for subject '{sub}'. Skipping generic fallback to avoid unrelated questions.")

    logger.info(f"Final aggregated subject quiz questions count: {len(questions)}")
    # Return exactly target count
    return questions[:count], job_title

def evaluate_dsa_code_with_llm(question_text: str, correct_answer: str, user_code: str, language: Optional[str] = None) -> dict:
    """
    Uses OpenRouter LLM to evaluate user's DSA code submission.
    Returns: {"is_correct": bool, "explanation": str}
    """
    lang_context = f"\nThe candidate answered in {language}, evaluate accordingly.\n" if language else ""
    prompt = f"""
Evaluate the candidate's code solution for the following coding question.
{lang_context}
Question:
{question_text}

Reference Solution:
{correct_answer}

User's Code Submission:
{user_code}

Determine if the user's code is functionally correct and solves the problem (even if written in a different valid style or language).
Analyze time/space complexity and correctness of logic.

Return exactly a JSON object:
{{
  "is_correct": true,  // or false
  "explanation": "Explain your grading decision and offer feedback/time complexity review."
}}

No markdown, no wrappers, only valid JSON.
"""
    try:
        response = _call_openrouter_api(
            messages=[
                {"role": "system", "content": "You are a grading assistant that outputs only valid JSON objects."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.2,
            timeout=25.0
        )
    except Exception as api_err:
        logger.error("DSA grading API call failed: %s", api_err)
        raise api_err

    try:
        content = response.choices[0].message.content
        return _clean_json_response(content)
    except Exception as parse_err:
        logger.error("DSA grading JSON parse failed: %s", parse_err)
        return {
            "is_correct": False,
            "explanation": f"Grading parsing error: {str(parse_err)}"
        }
