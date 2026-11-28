from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
import json
import io
import logging
from models.database import TailoredResume 
from services.llm_service import tailor_resume_for_jd  
from models.schemas import TailorForJDRequest, TailorForJDResponse 

from routers.auth import get_current_user
from limiter import limiter
from models.database import (
    get_db,
    ResumeSession,
    InterviewQuestion
)

from models.schemas import ScoreResponse, SessionHistoryItem, ATSCheckResponse, ContentAnalysisResponse

from services.pdf_parser import (
    extract_text_from_pdf,
    validate_pdf,
    PasswordProtectedPDFError
)

from services.llm_service import (
    score_resume,
    generate_interview_questions,
    rewrite_resume_for_ats,
    handle_llm_exception,
    check_ats_parseability,
    analyze_resume_content,
    _executor,
)

from services.resume_pdf_generator import generate_ats_pdf

router = APIRouter(
    prefix="/api/resume",
    tags=["resume"]
)

logger = logging.getLogger(__name__)


def validate_uploaded_file(file: UploadFile, file_bytes: bytes):
    if len(file_bytes) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="File too large. Maximum size is 5 MB"
        )
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type != "application/pdf" or file_bytes[:5] != b"%PDF-":
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are accepted"
        )


@router.post(
    "/upload-and-score",
    response_model=ScoreResponse
)
@limiter.limit("10/hour")
def upload_and_score(
    request: Request,
    resume: UploadFile = File(...),
    job_title: str = Form(...),
    job_description: str = Form(""),
    generate_questions: bool = Query(True),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Upload resume PDF, job title (mandatory) and job description (optional).
    Extract resume text.
    Score resume using LLM.
    Generate interview questions.
    Save everything to database.
    """

    job_title = (job_title or "").strip()
    job_description = (job_description or "").strip()

    if not job_title:
        raise HTTPException(
            status_code=400,
            detail="Job title is required"
        )

    # Read uploaded file
    resume.file.seek(0)
    file_bytes = resume.file.read()
    validate_uploaded_file(resume, file_bytes)

    # Validate PDF
    try:
        if not validate_pdf(file_bytes):
            raise HTTPException(
                status_code=400,
                detail="Invalid PDF file"
            )
    except PasswordProtectedPDFError as e:
        raise HTTPException(
            status_code=400,
            detail="This PDF is password-protected"
        )

    # Extract text
    resume_text = extract_text_from_pdf(file_bytes)

    if len(resume_text.strip()) < 100:
        raise HTTPException(
            status_code=400,
            detail="Could not extract enough text from PDF"
        )

    # Score resume (and generate questions concurrently if requested)
    if generate_questions:
        score_future = _executor.submit(score_resume, resume_text, job_title, job_description)
        questions_future = _executor.submit(generate_interview_questions, resume_text, job_title, job_description, 1)

        # Primary: Wait for score_resume (mandatory)
        try:
            score_data = score_future.result()
        except Exception as e:
            questions_future.cancel()
            handle_llm_exception(e)

        # Secondary: Wait for generate_interview_questions (isolated, non-fatal if it fails)
        questions_data = []
        try:
            questions_data = questions_future.result()
        except Exception as qe:
            logger.warning("Question generation failed or timed out during upload_and_score: %s", qe)
            questions_data = []
    else:
        try:
            score_data = score_resume(
                resume_text,
                job_title,
                job_description
            )
        except Exception as e:
            handle_llm_exception(e)
        questions_data = []

    # Calculate skill changes compared to the previous user session
    previous_session = db.query(ResumeSession).filter(
        ResumeSession.user_id == current_user.id
    ).order_by(ResumeSession.created_at.desc()).first()

    parent_id = previous_session.id if previous_session else None
    version_num = (previous_session.version + 1) if (previous_session and previous_session.version) else 1

    current_matched = score_data.get("matched_skills", [])
    current_missing = score_data.get("missing_skills", [])
    improved_skills = []
    down_skills = []

    if previous_session:
        prev_matched = json.loads(previous_session.matched_skills or '[]')
        prev_missing = json.loads(previous_session.missing_skills or '[]')

        improved_skills = [skill for skill in current_matched if skill not in prev_matched]
        down_skills = [skill for skill in prev_matched if skill not in current_matched]

    # Save session
    session = ResumeSession(
        user_id=current_user.id,
        resume_text=resume_text,
        job_title=job_title,
        job_description=job_description,
        fit_score=score_data.get("fit_score", 0),
        matched_skills=json.dumps(current_matched),
        missing_skills=json.dumps(current_missing),
        summary=score_data.get("summary", ""),
        mistakes=json.dumps(score_data.get("mistakes", [])),
        recommendations=json.dumps(score_data.get("recommendations", [])),
        parent_session_id=parent_id,
        version=version_num,
        jd_used=score_data.get("jd_used", True)
    )

    db.add(session)
    db.commit()
    db.refresh(session)

    # Save interview questions if successfully generated
    if generate_questions and isinstance(questions_data, list) and len(questions_data) > 0:
        try:
            for q in questions_data:
                question_text = str(
                    q.get("question_text", "")
                ).strip()

                if not question_text:
                    logger.warning("Skipping empty question: %s", q)
                    continue

                question = InterviewQuestion(
                    session_id=session.id,
                    question_text=question_text,
                    category=q.get(
                        "category",
                        "technical"
                    ),
                    difficulty=q.get(
                        "difficulty",
                        "easy"
                    )
                )

                db.add(question)

            db.commit()

        except Exception as e:
            logger.error("Error saving generated questions to database: %s", e)

    # Return response
    return ScoreResponse(
        session_id=session.id,
        fit_score=score_data.get("fit_score", 0),
        job_title=session.job_title,
        matched_skills=current_matched,
        missing_skills=current_missing,
        summary=score_data.get("summary", ""),
        recommendations=score_data.get("recommendations", []),
        improved_skills=improved_skills,
        down_skills=down_skills,
        mistakes=score_data.get("mistakes", []),
        created_at=session.created_at,
        jd_used=session.jd_used
    )


@router.post(
    "/session/{session_id}/ats-check",
    response_model=ATSCheckResponse
)
def run_ats_check(
    session_id: int,
    resume: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Accepts resume PDF only (no job title, no JD).
    Runs rule-based parseability check.
    Saves results to the database.
    """
    resume.file.seek(0)
    file_bytes = resume.file.read()
    validate_uploaded_file(resume, file_bytes)

    # Validate PDF
    try:
        if not validate_pdf(file_bytes):
            raise HTTPException(
                status_code=400,
                detail="Invalid PDF file"
            )
    except PasswordProtectedPDFError as e:
        raise HTTPException(
            status_code=400,
            detail="This PDF is password-protected"
        )

    resume_text = extract_text_from_pdf(file_bytes)
    results = check_ats_parseability(file_bytes)

    if session_id == 0:
        session = ResumeSession(
            user_id=current_user.id,
            resume_text=resume_text,
            is_ats_check=True,
            is_parseable=results["is_parseable"],
            sections_detected=json.dumps(results["sections_detected"]),
            contact_info_found=results["contact_info_found"],
            layout_issues=json.dumps(results["layout_issues"]),
            overall_pass=results["overall_pass"],
            suggestions=json.dumps(results["suggestions"]),
            ats_score=results.get("ats_score", 0),
            version=1
        )
        db.add(session)
    else:
        session = db.query(ResumeSession).filter(
            ResumeSession.id == session_id,
            ResumeSession.user_id == current_user.id
        ).first()

        if not session:
            raise HTTPException(
                status_code=404,
                detail="Session not found"
            )

        session.resume_text = resume_text
        session.is_ats_check = True
        session.is_parseable = results["is_parseable"]
        session.sections_detected = json.dumps(results["sections_detected"])
        session.contact_info_found = results["contact_info_found"]
        session.layout_issues = json.dumps(results["layout_issues"])
        session.overall_pass = results["overall_pass"]
        session.suggestions = json.dumps(results["suggestions"])
        session.ats_score = results.get("ats_score", 0)

    db.commit()
    db.refresh(session)

    return ATSCheckResponse(
        session_id=session.id,
        is_parseable=session.is_parseable,
        sections_detected=results["sections_detected"],
        contact_info_found=session.contact_info_found,
        layout_issues=results["layout_issues"],
        overall_pass=session.overall_pass,
        suggestions=results["suggestions"],
        ats_score=session.ats_score if session.ats_score is not None else results.get("ats_score", 0),
        created_at=session.created_at
    )


@router.post(
    "/session/{session_id}/content-analysis",
    response_model=ContentAnalysisResponse
)
def run_content_analysis(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Runs LLM-based Tier 2 Deep Content Analysis on a resume session.
    Evaluates summary clarity, weak phrasing, missing metrics, and provides concrete rewrite fixes.
    """
    session = db.query(ResumeSession).filter(
        ResumeSession.id == session_id,
        ResumeSession.user_id == current_user.id
    ).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    if not session.resume_text or len(session.resume_text.strip()) < 50:
        raise HTTPException(
            status_code=400,
            detail="Resume text is empty or non-extractable."
        )

    analysis = analyze_resume_content(session.resume_text)

    session.content_score = analysis.get("content_score", 70)
    session.summary_critique = analysis.get("summary_critique", "")
    session.content_issues = json.dumps(analysis.get("flagged_issues", []))

    db.commit()
    db.refresh(session)

    return ContentAnalysisResponse(
        session_id=session.id,
        parseability_score=session.ats_score,
        content_score=session.content_score,
        summary_critique=session.summary_critique,
        flagged_issues=analysis.get("flagged_issues", []),
        created_at=session.created_at
    )


@router.get("/session/{session_id}")
def get_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get saved analysis session
    """

    session = (
        db.query(ResumeSession)
        .filter(ResumeSession.id == session_id)
        .first()
    )

    if not session or session.user_id != current_user.id:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    created_at = session.created_at
    previous_session = db.query(ResumeSession).filter(
        ResumeSession.user_id == current_user.id,
        ResumeSession.id != session.id
    ).order_by(ResumeSession.created_at.desc()).first()

    current_matched = json.loads(session.matched_skills or '[]')
    current_missing = json.loads(session.missing_skills or '[]')
    improved_skills = []
    down_skills = []

    if previous_session:
        prev_matched = json.loads(previous_session.matched_skills or '[]')
        prev_missing = json.loads(previous_session.missing_skills or '[]')

        improved_skills = [skill for skill in current_matched if skill not in prev_matched]
        down_skills = [skill for skill in prev_matched if skill not in current_matched]


    return {
        "id": session.id,
        "fit_score": session.fit_score,
        "matched_skills": current_matched,
        "missing_skills": current_missing,
        "summary": session.summary,
        "created_at": created_at,
        "improved_skills": improved_skills,
        "down_skills": down_skills,
        "mistakes": json.loads(session.mistakes or '[]'),
        "recommendations": json.loads(session.recommendations or '[]'),
        "ats_score": session.ats_score,
        "content_score": session.content_score,
        "summary_critique": session.summary_critique,
        "content_issues": json.loads(session.content_issues or '[]'),
        "jd_used": getattr(session, "jd_used", True)
    }


@router.get("/sessions", response_model=list[SessionHistoryItem])
def get_session_history(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    sessions = (
        db.query(ResumeSession)
        .filter(ResumeSession.user_id == current_user.id)
        .order_by(ResumeSession.created_at.desc())
        .limit(8)
        .all()
    )

    return [
        {
            "session_id": s.id,
            "fit_score": s.fit_score,
            "job_title": s.job_title or "",
            "matched_skills": json.loads(s.matched_skills or '[]'),
            "missing_skills": json.loads(s.missing_skills or '[]'),
            "summary": s.summary,
            "created_at": s.created_at,
        }
        for s in sessions
    ]


import difflib

@router.get("/history/{user_id}")
def get_user_history(
    user_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get all resume sessions for a user ordered by upload date, with score trend data.
    """
    if current_user.id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: You can only view your own history"
        )

    sessions = db.query(ResumeSession).filter(
        ResumeSession.user_id == user_id
    ).order_by(ResumeSession.created_at.desc()).all()

    history_items = []
    score_trend = []

    for s in sessions:
        history_items.append({
            "session_id": s.id,
            "version": s.version or 1,
            "parent_session_id": s.parent_session_id,
            "fit_score": s.fit_score or 0.0,
            "created_at": s.created_at,
            "summary": s.summary or "",
            "matched_skills": json.loads(s.matched_skills or '[]'),
            "missing_skills": json.loads(s.missing_skills or '[]'),
            "job_title": s.job_title or "",
            "job_description": s.job_description or ""
        })

    # Chronological sort for the trend graph
    trend_sessions = sorted(sessions, key=lambda x: x.created_at)
    for s in trend_sessions:
        score_trend.append({
            "date": s.created_at.strftime("%Y-%m-%d %H:%M") if s.created_at else "",
            "score": s.fit_score or 0.0,
            "version": s.version or 1
        })

    return {
        "history": history_items,
        "score_trend": score_trend
    }


@router.get("/diff/{session_id_a}/{session_id_b}")
def get_resume_diff(
    session_id_a: int,
    session_id_b: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Compute text differences, score delta, and skills delta between two sessions.
    """
    session_a = db.query(ResumeSession).filter(ResumeSession.id == session_id_a).first()
    session_b = db.query(ResumeSession).filter(ResumeSession.id == session_id_b).first()

    if not session_a or not session_b:
        raise HTTPException(
            status_code=404,
            detail="One or both sessions not found"
        )

    if session_a.user_id != current_user.id or session_b.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: You can only compare your own sessions"
        )

    # 1. Compute inline diff using SequenceMatcher (word-level)
    words_a = (session_a.resume_text or "").split()
    words_b = (session_b.resume_text or "").split()

    matcher = difflib.SequenceMatcher(None, words_a, words_b)
    inline_diff = []

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == 'equal':
            inline_diff.append({
                "type": "equal",
                "value": " ".join(words_a[i1:i2]) + " "
            })
        elif tag == 'delete':
            inline_diff.append({
                "type": "delete",
                "value": " ".join(words_a[i1:i2]) + " "
            })
        elif tag == 'insert':
            inline_diff.append({
                "type": "insert",
                "value": " ".join(words_b[j1:j2]) + " "
            })
        elif tag == 'replace':
            inline_diff.append({
                "type": "delete",
                "value": " ".join(words_a[i1:i2]) + " "
            })
            inline_diff.append({
                "type": "insert",
                "value": " ".join(words_b[j1:j2]) + " "
            })

    # 2. Compute deltas
    score_delta = (session_b.fit_score or 0.0) - (session_a.fit_score or 0.0)

    skills_a_matched = set(json.loads(session_a.matched_skills or '[]'))
    skills_b_matched = set(json.loads(session_b.matched_skills or '[]'))

    skills_a_missing = set(json.loads(session_a.missing_skills or '[]'))
    skills_b_missing = set(json.loads(session_b.missing_skills or '[]'))

    matched_added = list(skills_b_matched - skills_a_matched)
    matched_removed = list(skills_a_matched - skills_b_matched)

    missing_added = list(skills_b_missing - skills_a_missing)
    missing_removed = list(skills_a_missing - skills_b_missing)

    return {
        "version_a": session_a.version or 1,
        "version_b": session_b.version or 1,
        "score_a": session_a.fit_score or 0.0,
        "score_b": session_b.fit_score or 0.0,
        "score_delta": round(score_delta, 1),
        "skills_delta": {
            "matched_added": matched_added,
            "matched_removed": matched_removed,
            "missing_added": missing_added,
            "missing_removed": missing_removed
        },
        "inline_diff": inline_diff
    }


@router.get("/percentile/{session_id}")
def get_resume_percentile(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Get percentile rank of this resume fit score compared to other candidates.
    """
    session = db.query(ResumeSession).filter(ResumeSession.id == session_id).first()
    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )
        
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: You can only view percentiles for your own session"
        )
        
    target_score = session.fit_score or 0.0
    target_jd = (session.job_description or "").lower()
    target_title = (session.job_title or "").lower()

    # Keyword match on job_title first (always present), fall back to job_description
    keywords = ["python", "react", "frontend", "backend", "ml", "machine learning", "data scientist", "data engineer", "devops", "java", "golang"]
    matched_keywords = [kw for kw in keywords if kw in target_jd or kw in target_title]

    query = db.query(ResumeSession.fit_score).filter(
        ResumeSession.id != session_id,
        ResumeSession.fit_score.isnot(None)
    )
    is_filtered = False

    from sqlalchemy import or_

    # Prefer exact/similar job_title match when available
    title_conditions = []
    if target_title:
        title_conditions.append(ResumeSession.job_title.ilike(f"%{target_title}%"))

    if matched_keywords:
        title_conditions += [ResumeSession.job_description.ilike(f"%{kw}%") for kw in matched_keywords]
        title_conditions += [ResumeSession.job_title.ilike(f"%{kw}%") for kw in matched_keywords]

    if title_conditions:
        filtered_query = query.filter(or_(*title_conditions))

        # Fallback to all sessions if matching pool is too small (< 3 other sessions)
        if filtered_query.count() >= 3:
            query = filtered_query
            is_filtered = True
            
    compared_sessions = query.all()
    other_scores = [row[0] for row in compared_sessions]
    
    total_compared = len(other_scores)
    if total_compared == 0:
        percentile = 100.0
    else:
        count_lower_or_equal = sum(1 for s in other_scores if s <= target_score)
        percentile = (count_lower_or_equal / total_compared) * 100.0
        
    percentile = round(percentile, 1)
    role_type = "similar roles" if is_filtered else "all roles"
    comparison_sentence = f"You scored higher than {percentile}% of candidates for {role_type}."
    
    return {
        "percentile": percentile,
        "total_compared": total_compared,
        "comparison_sentence": comparison_sentence
    }


@router.get("/session/{session_id}/download-fixed-resume")
def download_fixed_resume(
    session_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """
    Rewrites the resume for this session into a clean ATS-friendly format,
    fixing the previously identified mistakes, and returns it as a PDF.
    """
    session = db.query(ResumeSession).filter(ResumeSession.id == session_id).first()

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: You can only download your own resume"
        )

    if not session.resume_text or len(session.resume_text.strip()) == 0:
        raise HTTPException(
            status_code=400,
            detail="This session does not contain any extracted resume text"
        )

    mistakes = json.loads(session.mistakes or '[]')
    missing_skills = json.loads(session.missing_skills or '[]')
    recommendations = json.loads(session.recommendations or '[]')

    try:
        rewritten = rewrite_resume_for_ats(
            resume_text=session.resume_text,
            job_title=getattr(session, "job_title", "") or "",
            job_description=session.job_description or "",
            mistakes=mistakes,
            missing_skills=missing_skills,
            recommendations=recommendations
        )
    except Exception as e:
        handle_llm_exception(e)

    try:
        pdf_bytes = generate_ats_pdf(rewritten)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"PDF generation failed: {str(e)}"
        )

    import re
    full_name = (rewritten.get("full_name") or "Resume").strip()
    safe_name = full_name.replace(" ", "_")
    safe_name = re.sub(r'[\\/*?:"<>|]', '', safe_name)
    if not safe_name:
        safe_name = "Candidate"
    filename = f"{safe_name}_Resume_Fixed.pdf"

    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        }
    )


@router.post("/session/{session_id}/tailor-for-jd", response_model=TailorForJDResponse)
@limiter.limit("10/hour")
def tailor_for_jd(
    request: Request,
    session_id: int,
    payload: TailorForJDRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    session = db.query(ResumeSession).filter(ResumeSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Forbidden: You can only tailor your own resume")

    jd = (payload.job_description or "").strip()

    job_title = (payload.job_title or session.job_title or "").strip()

    try:
        tailored = tailor_resume_for_jd(
            resume_text=session.resume_text,
            job_title=job_title,
            job_description=jd,
        )
    except Exception as e:
        handle_llm_exception(e)

    record = TailoredResume(
        session_id=session.id,
        job_title=job_title,
        job_description=jd,
        resume_data=json.dumps(tailored),
        matched_keywords=json.dumps(tailored.get("matched_keywords", [])),
        missing_keywords=json.dumps(tailored.get("missing_keywords", [])),
        tailoring_note=tailored.get("tailoring_note", ""),
        jd_used=tailored.get("jd_used", True)
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return TailorForJDResponse(
        tailored_id=record.id,
        full_name=tailored.get("full_name", ""),
        matched_keywords=tailored.get("matched_keywords", []),
        missing_keywords=tailored.get("missing_keywords", []),
        tailoring_note=tailored.get("tailoring_note", ""),
        created_at=record.created_at,
        jd_used=record.jd_used
    )


@router.get("/tailored/{tailored_id}/download")
def download_tailored_resume(
    tailored_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    record = db.query(TailoredResume).filter(TailoredResume.id == tailored_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Tailored resume not found")

    session = db.query(ResumeSession).filter(ResumeSession.id == record.session_id).first()
    if not session or session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Forbidden")

    resume_data = json.loads(record.resume_data)
    try:
        pdf_bytes = generate_ats_pdf(resume_data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF generation failed: {str(e)}")

    import re
    full_name = (resume_data.get("full_name") or "Resume").strip()
    safe_name = re.sub(r'[\\/*?:"<>|]', '', full_name.replace(" ", "_")) or "Candidate"
    filename = f"{safe_name}_Tailored_Resume.pdf"

    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )

