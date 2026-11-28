import os
import smtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from services.llm_service import client, MODEL

logger = logging.getLogger(__name__)

# Load settings from environment
SMTP_HOST = os.getenv("SMTP_HOST", "localhost")
SMTP_PORT = int(os.getenv("SMTP_PORT", "1025"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL", "noreply@screener.ai")

def send_email(to_email: str, subject: str, html_content: str):
    """
    Sends an email using Python's smtplib.
    """
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = SMTP_FROM_EMAIL
    msg["To"] = to_email
    
    part = MIMEText(html_content, "html")
    msg.attach(part)
    
    try:
        server = smtplib.SMTP(SMTP_HOST, SMTP_PORT)
        if SMTP_PORT == 587:
            server.starttls()
        if SMTP_USER and SMTP_PASSWORD:
            server.login(SMTP_USER, SMTP_PASSWORD)
            
        server.sendmail(SMTP_FROM_EMAIL, to_email, msg.as_string())
        server.quit()
        logger.info("[EmailService] Successfully sent email to %s", to_email)
    except Exception as e:
        logger.error("[EmailService] Error sending email to %s: %s", to_email, e)

def send_welcome_email(user_email: str):
    """
    Sends a welcome email to the user upon registration.
    """
    subject = "Welcome to AI Resume Screener!"
    html_content = f"""
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #2563eb; margin-bottom: 16px;">Welcome to AI Resume Screener!</h2>
      <p>Hi there,</p>
      <p>Thank you for registering on our platform! We are thrilled to help you analyze your resumes, practice with interactive AI interviews, and excel in your tech career.</p>
      <p>Here is what you can explore right now:</p>
      <ul style="line-height: 1.6;">
        <li><strong>Resume Analysis:</strong> Get a visual fit score, identify missing skills, and view version histories.</li>
        <li><strong>AI Mock Interviews:</strong> Experience conversational interviews that speak to you and review granular feedback.</li>
        <li><strong>DSA & Reasoning Quizzes:</strong> Test your logical skills on our interactive leaderboards.</li>
      </ul>
      <p style="margin-top: 24px;">To get started, simply log in and upload your first resume!</p>
      <p style="margin-top: 24px; font-size: 13px; color: #64748b; border-t: 1.5px solid #f1f5f9; pt: 16px;">
        Need help? Reply directly to this message. You can manage your email notifications at any time in your profile Settings.
      </p>
    </div>
    """
    send_email(user_email, subject, html_content)

def generate_weekly_quiz_challenge_prompt() -> str:
    """
    Calls the LLM model to generate a technical weekly quiz question prompt.
    """
    prompt = """
You are a technical interviewer and career coach.
Generate a short, engaging technical interview question or brain teaser for a weekly developer digest email.
This should be a single programming question or logical sequence reasoning puzzle (e.g. from DSA or Reasoning categories).
Keep it under 3 sentences. Do not write code or explanations, just the prompt itself.
Example: "Challenge: Implement a function to find the longest palindromic substring in O(N^2) time. Think about how to expand around centers!"
"""
    try:
        response = client.chat.completions.create(
            model=MODEL,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.7,
            timeout=15.0
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        logger.error("[EmailService] Error generating LLM quiz challenge: %s", e)
        return "Challenge: Write a function to check if a binary tree is symmetric. Think about how to compare left and right subtrees recursively!"

def send_weekly_digest(user_email: str, stats: dict):
    """
    Sends a tailored performance digest to active users.
    """
    subject = "Your Weekly AI Resume Screener Digest"
    
    streak = stats.get("streak", 0)
    score_trend = stats.get("score_trend", "No resume uploads this week")
    quiz_challenge = stats.get("quiz_challenge", "")
    if not quiz_challenge:
        quiz_challenge = generate_weekly_quiz_challenge_prompt()
        
    html_content = f"""
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #2563eb; margin-bottom: 16px;">Your Weekly Performance Digest</h2>
      <p>Hi there,</p>
      <p>Here is your career preparation activity summary from the past week:</p>
      
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 16px 0;">
        <p style="margin: 4px 0;">📊 <strong>Practice Streak:</strong> {streak} days</p>
        <p style="margin: 4px 0;">📈 <strong>Fit Score Trend:</strong> {score_trend}</p>
      </div>
      
      <div style="border-left: 4px solid #3b82f6; padding-left: 16px; margin: 24px 0;">
        <h3 style="color: #1d4ed8; margin: 0 0 8px 0;">💡 Weekly Quiz Challenge</h3>
        <p style="margin: 0; font-style: italic; color: #374151;">{quiz_challenge}</p>
      </div>
      
      <p style="margin-top: 24px; font-size: 13px; color: #64748b; border-top: 1.5px solid #f1f5f9; padding-top: 16px;">
        You are receiving this because you opted into weekly digests. You can disable this anytime in your account Settings.
      </p>
    </div>
    """
    send_email(user_email, subject, html_content)
