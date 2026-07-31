import os
import sys
import json
import asyncio
from dotenv import load_dotenv

backend_path = r"d:\Projects\ai-resume-screener\backend"
sys.path.append(backend_path)
load_dotenv(dotenv_path=os.path.join(backend_path, ".env"))

from services.quiz_generator import generate_quiz_questions

job_desc = "Looking for a Python developer with FastAPI and SQL experience."
resume_text = """
Khushi Akar
khushiakar81@gmail.com | +91 7014284562 | Jaipur, Rajasthan, India | linkedin.com/in/khushi-akar | github.com/Khushi-Akar
SUMMARY: Experienced undergraduate in AI and Data Science. Strong skills in Python, FastAPI, SQL, React, PyTorch.
"""

def verify_run(run_idx):
    print(f"\n--- Running Verification Run {run_idx}/5 ---")
    try:
        questions, detected_role = asyncio.run(generate_quiz_questions(job_desc, resume_text, count=20))
        print(f"Run {run_idx}: Successfully generated {len(questions)} questions. Detected Role: {detected_role}")
        
        # Count categories
        dsa_count = sum(1 for q in questions if q.get('category') == 'dsa')
        reasoning_count = sum(1 for q in questions if q.get('category') == 'reasoning')
        tech_count = sum(1 for q in questions if q.get('category') == 'technical')
        
        print(f"Counts: DSA = {dsa_count}, Reasoning = {reasoning_count}, Technical = {tech_count}")
        
        assert len(questions) == 20, f"Expected 20 questions, got {len(questions)}"
        assert dsa_count == 6, f"Expected 6 DSA questions, got {dsa_count}"
        assert reasoning_count == 6, f"Expected 6 Reasoning questions, got {reasoning_count}"
        assert tech_count == 8, f"Expected 8 Technical questions, got {tech_count}"
        
        # Validate format
        for idx, q in enumerate(questions):
            assert 'question_text' in q and q['question_text'], f"Q{idx} is missing question_text"
            assert 'category' in q and q['category'] in ['dsa', 'reasoning', 'technical'], f"Q{idx} has invalid category: {q.get('category')}"
            assert 'difficulty' in q and q['difficulty'] in ['easy', 'medium', 'hard'], f"Q{idx} has invalid difficulty: {q.get('difficulty')}"
            assert 'question_type' in q and q['question_type'] in ['mcq', 'text'], f"Q{idx} has invalid question_type: {q.get('question_type')}"
            assert 'correct_answer' in q, f"Q{idx} is missing correct_answer"
            assert 'explanation' in q, f"Q{idx} is missing explanation"
            
            # Category-specific validation
            if q['category'] == 'dsa':
                assert q['question_type'] == 'text', f"DSA Q{idx} must be 'text' type"
                assert q['options'] is None, f"DSA Q{idx} options must be null"
                assert q['time_limit'] == 120, f"DSA Q{idx} time_limit must be 120"
            elif q['category'] == 'reasoning':
                assert q['question_type'] == 'mcq', f"Reasoning Q{idx} must be 'mcq' type"
                assert isinstance(q['options'], list) and len(q['options']) == 4, f"Reasoning Q{idx} options must have 4 items"
                assert q['correct_answer'] in ['A', 'B', 'C', 'D'], f"Reasoning Q{idx} correct_answer must be A/B/C/D"
                assert q['time_limit'] == 60, f"Reasoning Q{idx} time_limit must be 60"
            elif q['category'] == 'technical':
                if q['question_type'] == 'mcq':
                    assert isinstance(q['options'], list) and len(q['options']) == 4, f"Technical MCQ Q{idx} options must have 4 items"
                    assert q['correct_answer'] in ['A', 'B', 'C', 'D'], f"Technical MCQ Q{idx} correct_answer must be A/B/C/D"
                    assert q['time_limit'] == 60, f"Technical MCQ Q{idx} time_limit must be 60"
                else:
                    assert q['options'] is None, f"Technical Text Q{idx} options must be null"
                    assert q['time_limit'] == 120, f"Technical Text Q{idx} time_limit must be 120"
                    
        print(f"Run {run_idx} PASSED all format, category, and distribution assertions.")
        return True
    except Exception as e:
        print(f"Run {run_idx} FAILED with error: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    print("Starting 5x Consecutive Quiz Generation Verification Runs...")
    results = []
    for i in range(1, 6):
        res = verify_run(i)
        results.append(res)
        
    print("\n==========================================")
    print("VERIFICATION RUNS COMPLETE")
    print(f"Passed: {sum(1 for r in results if r)}/5")
    print("==========================================")
    if all(results):
        print("All 5 verification runs passed successfully!")
        sys.exit(0)
    else:
        print("One or more verification runs failed!")
        sys.exit(1)
