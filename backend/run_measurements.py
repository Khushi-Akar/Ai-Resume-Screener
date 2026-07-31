import os
import sys
import time
import requests
import asyncio
from dotenv import load_dotenv

# Ensure backend path is in Python path
backend_path = r"d:\Projects\ai-resume-screener\backend"
sys.path.append(backend_path)

# Set MEASURE_LLM environment variable before importing services
os.environ["MEASURE_LLM"] = "true"

load_dotenv(dotenv_path=os.path.join(backend_path, ".env"))

# Import target services
from services.pdf_parser import extract_text_from_pdf
from services.llm_service import score_resume, generate_interview_questions, llm_call_measurements
from services.quiz_generator import generate_quiz_questions
from services.conversational_interview import start_interview, get_next_question

def log_quota(flow_name):
    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key:
        print(f"[{flow_name}] Warning: OPENROUTER_API_KEY not found for quota logging.")
        return
    try:
        response = requests.get("https://openrouter.ai/api/v1/key", headers={"Authorization": f"Bearer {api_key}"})
        if response.status_code == 200:
            data = response.json().get("data", {})
            usage_daily = data.get("usage_daily", "N/A")
            usage = data.get("usage", "N/A")
            limit_remaining = data.get("limit_remaining", "N/A")
            print(f"\n[QUOTA STATUS] After {flow_name}: usage_daily = {usage_daily}, limit_remaining = {limit_remaining}, overall_usage = {usage}")
        else:
            print(f"\n[{flow_name}] Failed to fetch quota: HTTP {response.status_code}")
    except Exception as e:
        print(f"\n[{flow_name}] Error fetching quota: {e}")

def main():
    print("="*80)
    print("                    RUNNING REAL LLM MEASUREMENT SCRIPT")
    print("="*80)
    
    # 1. Check sample PDF file path
    pdf_path = os.path.join(backend_path, "fixed_resume_4.pdf")
    if not os.path.exists(pdf_path):
        print(f"Error: Required sample file {pdf_path} not found.")
        sys.exit(1)
    
    # Extract resume text
    with open(pdf_path, "rb") as f:
        file_bytes = f.read()
    resume_text = extract_text_from_pdf(file_bytes)
    print(f"Extracted resume text length: {len(resume_text)} characters.")
    
    # Clean measurements list before running
    llm_call_measurements.clear()
    
    # Initial quota status check
    log_quota("Initial State")
    
    # ==========================================
    # FLOW A: Upload + Score Resume
    # ==========================================
    flow_a_start = len(llm_call_measurements)
    print("\n--- Running Flow (a): Upload + Score Resume ---")
    job_title = "Python Software Engineer"
    job_desc = "Looking for a Python developer with FastAPI and SQL experience."
    
    # score resume
    print("Scoring resume...")
    score_data = score_resume(resume_text, job_title, job_desc)
    print(f"Scored Resume. Fit Score: {score_data.get('fit_score')}")
    
    # generate 1 question
    print("Generating initial interview question...")
    questions = generate_interview_questions(resume_text, job_title, job_desc, num_questions=1)
    print(f"Generated {len(questions)} initial question.")
    flow_a_calls = list(llm_call_measurements[flow_a_start:])
    
    # Log quota after Flow A
    log_quota("Flow (a) Upload + Score Resume")
    
    # ==========================================
    # FLOW B: Generate Quiz (20 questions mixed)
    # ==========================================
    flow_b_start = len(llm_call_measurements)
    print("\n--- Running Flow (b): Generate 20-Question Quiz ---")
    print("Generating 20-question quiz (will make 3 sequential calls internally)...")
    quiz_qs, role = asyncio.run(generate_quiz_questions(job_desc, resume_text, count=20))
    print(f"Generated {len(quiz_qs)} questions. Detected Role: {role}")
    flow_b_calls = list(llm_call_measurements[flow_b_start:])
    
    # Log quota after Flow B
    log_quota("Flow (b) Generate 20-Question Quiz")
    
    # ==========================================
    # FLOW C: Conversational Interview to Q9
    # ==========================================
    flow_c_start = len(llm_call_measurements)
    print("\n--- Running Flow (c): Conversational Interview (Q1 to Q9) ---")
    
    candidate_answers = [
        "I am a software engineer with 3 years of experience specializing in Python backend and machine learning. I have built API platforms and deployed NLP models to production.",
        "In my recent project, I designed a pipeline to analyze telemetry data using Pandas, Scikit-Learn, and FastAPI. It processed high-throughput data and reduced database query latency by optimization.",
        "To address data leakage, we make sure to perform all feature scaling and preprocessing inside the cross-validation folds after splitting the data, rather than before, to avoid training info bleeding into validation.",
        "I handle database connection pooling and query optimization in PostgreSQL by utilizing appropriate indexes and keeping transactions short to avoid lock contention.",
        "For automated testing, we use pytest to write unit and integration tests, mocking external API calls using pytest-mock to ensure tests run fast and isolated.",
        "We containerized all services using Docker and orchestrated them using Kubernetes for scalability and zero-downtime rolling deployments.",
        "For system monitoring and observability, we integrated Prometheus and Grafana to track API endpoints latency, memory usage, and error rates.",
        "I communicate closely with cross-functional product teams to translate business requirements into technical architectures and define API specifications."
    ]
    
    # Start interview
    print("Starting conversational interview (Q1)...")
    first_q = start_interview(resume_text, job_desc)
    print(f"Q1: {first_q.get('question')}")
    
    history = [
        {"role": "interviewer", "content": first_q.get("question"), "topic": first_q.get("topic")}
    ]
    
    # Loop for turns 2 to 9
    for turn_num in range(2, 10):
        ans = candidate_answers[turn_num - 2]
        print(f"\nCandidate Answer: '{ans[:60]}...'")
        print(f"Generating next interview question (Q{turn_num})...")
        
        # Decide next question
        next_q = get_next_question(
            conversation_history=history,
            candidate_answer=ans,
            resume_text=resume_text,
            job_description=job_desc,
            question_number=turn_num,
            max_questions=9
        )
        
        # Save to history for context
        history.append({"role": "candidate", "content": ans})
        history.append({"role": "interviewer", "content": next_q.get("question"), "topic": next_q.get("topic")})
        
        if next_q.get("action") == "CLOSE":
            print(f"Closing Message: {next_q.get('closing_message')}")
            break
        else:
            print(f"Q{turn_num}: {next_q.get('question')} (Action: {next_q.get('action')})")
            
    flow_c_calls = list(llm_call_measurements[flow_c_start:])
    
    # Log quota after Flow C
    log_quota("Flow (c) Conversational Interview")
    
    # ==========================================
    # PRINT RESULTS SUMMARY TABLE
    # ==========================================
    print("\n" + "="*80)
    print("                     REAL LLM CALL MEASUREMENTS SUMMARY")
    print("="*80)
    
    def print_flow_table(flow_name, calls):
        print(f"\nFlow: {flow_name}")
        print("-" * 80)
        print(f"{'Caller/Function':<32} | {'Prompt Tokens':<13} | {'Comp. Tokens':<12} | {'Latency (s)':<11}")
        print("-" * 80)
        total_p = 0
        total_c = 0
        total_t = 0.0
        for c in calls:
            print(f"{c['caller']:<32} | {c['prompt_tokens']:<13} | {c['completion_tokens']:<12} | {c['time_taken']:.2f}s")
            total_p += c['prompt_tokens']
            total_c += c['completion_tokens']
            total_t += c['time_taken']
        print("-" * 80)
        print(f"{'TOTALS':<32} | {total_p:<13} | {total_c:<12} | {total_t:.2f}s")
        print("-" * 80)
        return total_p, total_c, total_t

    total_prompt = 0
    total_comp = 0
    total_time = 0.0
    
    p_a, c_a, t_a = print_flow_table("(a) Upload + Score Resume", flow_a_calls)
    p_b, c_b, t_b = print_flow_table("(b) Generate 20-Question Quiz", flow_b_calls)
    p_c, c_c, t_c = print_flow_table("(c) Conversational Interview (Q1-Q9)", flow_c_calls)
    
    overall_p = p_a + p_b + p_c
    overall_c = c_a + c_b + c_c
    overall_t = t_a + t_b + t_c
    
    print("\n" + "="*80)
    print("OVERALL RUN TOTALS:")
    print(f"Total LLM Calls:      {len(llm_call_measurements)}")
    print(f"Total Prompt Tokens:   {overall_p}")
    print(f"Total Response Tokens: {overall_c}")
    print(f"Total Cumulative Time: {overall_t:.2f}s")
    print("="*80)

if __name__ == "__main__":
    main()
