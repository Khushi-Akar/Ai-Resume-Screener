from services.llm_service import client, MODEL
import json

def _clean_json_response_custom(text: str):
    text = text.strip()
    
    # Remove markdown code block wrappers
    if "```json" in text:
        text = text.split("```json")[1].split("```")[0].strip()
    elif "```" in text:
        text = text.split("```")[1].split("```")[0].strip()
        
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

def generate_quiz_questions(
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

    # 1. Generate DSA questions (text format)
    dsa_target = count if category == 'dsa' else (6 if category is None else 0)
    if dsa_target > 0:
        dsa_prompt = f"""
You are a senior algorithms instructor.
Generate exactly {dsa_target} Data Structures and Algorithms (DSA) coding questions of {difficulty or "a mix of easy, medium, and hard"} difficulty.
Include a mix of arrays, strings, graphs, DP, sorting, etc.
Include actual coding problem statements (e.g., "Given an array find the two numbers that sum to target").
Set question_type to "text". options must be null.

Return exactly a JSON array where each element has:
- "question_text": "Detailed coding problem description with a starter template in Python."
- "category": "dsa"
- "difficulty": "{difficulty or "easy"}" | "{difficulty or "medium"}" | "{difficulty or "hard"}"
- "question_type": "text"
- "options": null
- "correct_answer": "Reference solution code in Python."
- "explanation": "Detailed explanation of the solution, including time and space complexities."
- "time_limit": 120
"""
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=[
                    {"role": "system", "content": "You are a helpful assistant that outputs only raw, valid JSON arrays matching the requested format."},
                    {"role": "user", "content": dsa_prompt}
                ],
                temperature=0.7,
                timeout=30.0
            )
            dsa_qs = _clean_json_response_custom(response.choices[0].message.content)
            if isinstance(dsa_qs, list) and len(dsa_qs) > 0:
                for q in dsa_qs:
                    q['category'] = 'dsa'
                    q['question_type'] = 'text'
                    q['options'] = None
                    q['time_limit'] = 120
                    if difficulty:
                        q['difficulty'] = difficulty
                questions.extend(dsa_qs[:dsa_target])
        except Exception as e:
            print("DSA generation failed:", e)

    # 2. Generate Logical Reasoning questions (MCQ format)
    reasoning_target = count if category == 'reasoning' else (6 if category is None else 0)
    if reasoning_target > 0:
        reasoning_prompt = f"""
You are a logical reasoning and quantitative aptitude test creator.
Generate exactly {reasoning_target} logical reasoning multiple-choice questions (MCQs) of {difficulty or "a mix of easy, medium, and hard"} difficulty.
Include number series, pattern recognition, syllogisms, and analogies.
Set question_type to "mcq". options must be a list of 4 choices (A B C D).

Return exactly a JSON array where each element has:
- "question_text": "The reasoning question statement."
- "category": "reasoning"
- "difficulty": "{difficulty or "easy"}" | "{difficulty or "medium"}" | "{difficulty or "hard"}"
- "question_type": "mcq"
- "options": ["A) ...", "B) ...", "C) ...", "D) ..."]
- "correct_answer": "A" | "B" | "C" | "D"  // The letter corresponding to correct choice
- "explanation": "Logical step-by-step reasoning why that choice is correct."
- "time_limit": 60
"""
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=[
                    {"role": "system", "content": "You are a helpful assistant that outputs only raw, valid JSON arrays matching the requested format."},
                    {"role": "user", "content": reasoning_prompt}
                ],
                temperature=0.7,
                timeout=30.0
            )
            reasoning_qs = _clean_json_response_custom(response.choices[0].message.content)
            if isinstance(reasoning_qs, list) and len(reasoning_qs) > 0:
                for q in reasoning_qs:
                    q['category'] = 'reasoning'
                    q['question_type'] = 'mcq'
                    q['time_limit'] = 60
                    if difficulty:
                        q['difficulty'] = difficulty
                questions.extend(reasoning_qs[:reasoning_target])
        except Exception as e:
            print("Reasoning generation failed:", e)

    # 3. Generate Technical questions (MCQ or Text format)
    tech_target = count if category == 'technical' else (8 if category is None else 0)
    if tech_target > 0:
        tech_prompt = f"""
You are a technical interviewer specializing in {detected_role}.
Generate exactly {tech_target} technical questions of {difficulty or "a mix of easy, medium, and hard"} difficulty based on this job description:
"{job_description}"
And matching candidate's resume keywords:
"{resume_text}"

The questions must be role-specific for {detected_role}:
- If job is ML/AI: questions about model evaluation, overfitting, CNN, transformers, feature engineering.
- If job is software engineer: questions about system design, complexity, OOP, databases, REST APIs.
- If job is data analyst: questions about SQL, statistics, visualization, Excel, pandas.
- If job is frontend: questions about React, CSS, JavaScript, performance, accessibility.

Mix of MCQ (question_type="mcq" with 4 options A B C D and single-letter correct_answer) and text questions (question_type="text" with options=null and correct_answer = reference answer description).
Set time_limit to 60 for MCQ and 120 for text.

Return exactly a JSON array where each element has:
- "question_text": "The technical question statement."
- "category": "technical"
- "difficulty": "{difficulty or "easy"}" | "{difficulty or "medium"}" | "{difficulty or "hard"}"
- "question_type": "mcq" | "text"
- "options": ["A) ...", "B) ...", "C) ...", "D) ..."] or null (for text)
- "correct_answer": "A" | "B" | "C" | "D" or "Reference answer text"
- "explanation": "Detailed explanation of correct answer."
- "time_limit": 60 or 120
"""
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=[
                    {"role": "system", "content": "You are a helpful assistant that outputs only raw, valid JSON arrays matching the requested format."},
                    {"role": "user", "content": tech_prompt}
                ],
                temperature=0.7,
                timeout=30.0
            )
            tech_qs = _clean_json_response_custom(response.choices[0].message.content)
            if isinstance(tech_qs, list) and len(tech_qs) > 0:
                for q in tech_qs:
                    q['category'] = 'technical'
                    if q.get('question_type') == 'mcq':
                        q['time_limit'] = 60
                    else:
                        q['time_limit'] = 120
                        q['options'] = None
                    if difficulty:
                        q['difficulty'] = difficulty
                questions.extend(tech_qs[:tech_target])
        except Exception as e:
            print("Technical generation failed:", e)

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

def evaluate_dsa_code_with_llm(question_text: str, correct_answer: str, user_code: str) -> dict:
    """
    Uses OpenRouter LLM to evaluate user's DSA code submission.
    Returns: {"is_correct": bool, "explanation": str}
    """
    prompt = f"""
Evaluate the candidate's code solution for the following coding question.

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
        response = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": "You are a grading assistant that outputs only valid JSON objects."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.2,
            timeout=25.0
        )
        content = response.choices[0].message.content
        return _clean_json_response_custom(content)
    except Exception as e:
        print("Error evaluating user DSA code:", e)
        return {
            "is_correct": False,
            "explanation": f"Grading error: {str(e)}"
        }
