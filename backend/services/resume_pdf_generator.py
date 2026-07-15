import io

from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.lib.enums import TA_LEFT
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    ListFlowable,
    ListItem,
    HRFlowable,
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle


def _build_styles():
    styles = getSampleStyleSheet()

    styles.add(ParagraphStyle(
        name="NameHeader",
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        spaceAfter=2,
        alignment=TA_LEFT,
    ))

    styles.add(ParagraphStyle(
        name="ContactLine",
        fontName="Helvetica",
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#444444"),
        spaceAfter=10,
    ))

    styles.add(ParagraphStyle(
        name="SectionHeading",
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=15,
        spaceBefore=12,
        spaceAfter=4,
        textColor=colors.HexColor("#1a1a1a"),
    ))

    styles.add(ParagraphStyle(
        name="BodyText9",
        fontName="Helvetica",
        fontSize=9.5,
        leading=13.5,
        spaceAfter=2,
    ))

    styles.add(ParagraphStyle(
        name="EntryTitle",
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=13,
        spaceBefore=6,
    ))

    styles.add(ParagraphStyle(
        name="EntryMeta",
        fontName="Helvetica-Oblique",
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#555555"),
        spaceAfter=3,
    ))

    styles.add(ParagraphStyle(
        name="BulletText",
        fontName="Helvetica",
        fontSize=9.5,
        leading=13,
    ))

    styles.add(ParagraphStyle(
        name="NoteText",
        fontName="Helvetica-Oblique",
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#666666"),
        spaceBefore=10,
    ))

    return styles


def _sanitize_unicode(text: str) -> str:
    """
    Replaces Unicode punctuation that reportlab's base Helvetica font
    can't render (shows up as a ■ box) with safe ASCII equivalents.
    """
    if not text:
        return text

    replacements = {
        "\u2010": "-",   # hyphen
        "\u2011": "-",   # non-breaking hyphen
        "\u2012": "-",   # figure dash
        "\u2013": "-",   # en dash
        "\u2014": "--",  # em dash
        "\u2018": "'",   # left single quote
        "\u2019": "'",   # right single quote
        "\u201c": '"',   # left double quote
        "\u201d": '"',   # right double quote
        "\u2026": "...",  # ellipsis
        "\u00a0": " ",   # non-breaking space
        "\u2022": "-",   # bullet (we render bullets ourselves via ListFlowable)
    }
    for bad, good in replacements.items():
        text = text.replace(bad, good)
    return text


def _escape(text: str) -> str:
    if not text:
        return ""
    text = _sanitize_unicode(str(text))
    return (
        text
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def _section_heading(flowables, styles, text):
    flowables.append(Paragraph(_escape(text).upper(), styles["SectionHeading"]))
    flowables.append(HRFlowable(width="100%", thickness=0.75, color=colors.HexColor("#cccccc"), spaceAfter=4))


def _bullets(flowables, styles, items):
    if not items:
        return
    bullet_items = [
        ListItem(Paragraph(_escape(b), styles["BulletText"]), leftIndent=10, bulletColor=colors.HexColor("#333333"))
        for b in items if b and b.strip()
    ]
    if bullet_items:
        flowables.append(ListFlowable(
            bullet_items,
            bulletType="bullet",
            start="•",
            leftIndent=14,
            spaceBefore=2,
            spaceAfter=4,
        ))


def generate_ats_pdf(resume_data: dict) -> bytes:
    """
    Renders the structured resume_data (as produced by
    llm_service.rewrite_resume_for_ats) into an ATS-friendly PDF.
    Returns raw PDF bytes.
    """

    buffer = io.BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
        title=resume_data.get("full_name", "Resume"),
    )

    styles = _build_styles()
    flowables = []

    # Header
    if resume_data.get("full_name"):
        flowables.append(Paragraph(_escape(resume_data["full_name"]), styles["NameHeader"]))
    if resume_data.get("contact_line"):
        flowables.append(Paragraph(_escape(resume_data["contact_line"]), styles["ContactLine"]))

    # Summary
    if resume_data.get("summary"):
        _section_heading(flowables, styles, "Summary")
        flowables.append(Paragraph(_escape(resume_data["summary"]), styles["BodyText9"]))

    # Skills
    if resume_data.get("skills"):
        _section_heading(flowables, styles, "Skills")
        skills_line = " • ".join(_escape(s) for s in resume_data["skills"] if s)
        flowables.append(Paragraph(skills_line, styles["BodyText9"]))

    # Experience
    if resume_data.get("experience"):
        _section_heading(flowables, styles, "Experience")
        for entry in resume_data["experience"]:
            title = _escape(entry.get("title", ""))
            company = _escape(entry.get("company", ""))
            dates = _escape(entry.get("dates", ""))
            title_line = f"{title} — {company}" if company else title
            flowables.append(Paragraph(title_line, styles["EntryTitle"]))
            if dates:
                flowables.append(Paragraph(dates, styles["EntryMeta"]))
            _bullets(flowables, styles, entry.get("bullets", []))

    # Projects
    if resume_data.get("projects"):
        _section_heading(flowables, styles, "Projects")
        for proj in resume_data["projects"]:
            name = _escape(proj.get("name", ""))
            if name:
                flowables.append(Paragraph(name, styles["EntryTitle"]))
            _bullets(flowables, styles, proj.get("bullets", []))

    # Education
    if resume_data.get("education"):
        _section_heading(flowables, styles, "Education")
        for edu in resume_data["education"]:
            degree = _escape(edu.get("degree", ""))
            institution = _escape(edu.get("institution", ""))
            dates = _escape(edu.get("dates", ""))
            line = f"{degree} — {institution}" if institution else degree
            flowables.append(Paragraph(line, styles["EntryTitle"]))
            if dates:
                flowables.append(Paragraph(dates, styles["EntryMeta"]))

    # Certifications
    if resume_data.get("certifications"):
        _section_heading(flowables, styles, "Certifications")
        _bullets(flowables, styles, resume_data["certifications"])

    # Improvement note (not part of the "official" resume, shown as a footer note)
    if resume_data.get("improvement_note"):
        flowables.append(Spacer(1, 6))
        flowables.append(Paragraph(
            f"Note: {_escape(resume_data['improvement_note'])}",
            styles["NoteText"]
        ))

    doc.build(flowables)

    pdf_bytes = buffer.getvalue()
    buffer.close()

    return pdf_bytes
