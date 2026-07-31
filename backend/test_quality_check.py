import sys
import os
sys.path.insert(0, os.path.dirname(__file__))  # adjust if needed so quiz_generator imports cleanly

from services.quiz_generator import _is_low_quality_question

def test_known_bad_question():
    bad_question = {
        "question_text": "Write a function to ...\n```python\ndef solve(arr):\n    pass\n```",
        "correct_answer": "def solve(arr):\n    return sorted(arr)",
        "explanation": "Sort the list."
    }
    result = _is_low_quality_question(bad_question)
    assert result is True, f"Expected True (should be rejected) but got {result}"
    print("PASS: known bad question correctly flagged as low quality")

def test_known_good_question():
    good_question = {
        "question_text": "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. You may assume each input has exactly one solution.\n```python\ndef two_sum(nums, target):\n    pass\n```",
        "correct_answer": "def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i",
        "explanation": "Use a hash map to track seen values."
    }
    result = _is_low_quality_question(good_question)
    assert result is False, f"Expected False (should pass) but got {result}"
    print("PASS: known good question correctly NOT flagged")

def test_malformed_markdown_question():
    malformed_question = {
        "question_text": "def reverse_string(s):\n    pass\n```Reverse a string using slicing.",
        "correct_answer": "def reverse_string(s):\n    return s[::-1]",
        "explanation": "Use list slicing."
    }
    result = _is_low_quality_question(malformed_question)
    assert result is True, f"Expected True (should be rejected) but got {result}"
    print("PASS: malformed markdown question correctly flagged as low quality")

if __name__ == "__main__":
    test_known_bad_question()
    test_known_good_question()
    test_malformed_markdown_question()
    print("ALL TESTS PASSED")
