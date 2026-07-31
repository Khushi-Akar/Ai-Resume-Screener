import io
from pypdf import PdfReader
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

DEFAULT_ORDER = ["summary", "skills", "experience", "projects", "education", "certifications"]

FIT_STEPS = [
    (1.00, 0.75),
    (0.93, 0.70),
    (0.87, 0.65),
    (0.82, 0.60),
    (0.78, 0.55),
]


def _build_styles(scale: float = 1.0):
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(
        name="NameHeader", fontName="Helvetica-Bold",
        fontSize=20 * scale, leading=24 * scale, spaceAfter=2, alignment=TA_LEFT,
    ))
    styles.add(ParagraphStyle(
        name="ContactLine", fontName="Helvetica",
        fontSize=9.5 * scale, leading=13 * scale,
        textColor=colors.HexColor("#444444"), spaceAfter=10 * scale,
    ))
    styles.add(ParagraphStyle(
        name="SectionHeading", fontName="Helvetica-Bold",
        fontSize=12 * scale, leading=15 * scale,
        spaceBefore=12 * scale, spaceAfter=4 * scale,
        textColor=colors.HexColor("#1a1a1a"),
    ))
    styles.add(ParagraphStyle(
        name="BodyText9", fontName="Helvetica",
        fontSize=9.5 * scale, leading=13.5 * scale, spaceAfter=2 * scale,
    ))
    styles.add(ParagraphStyle(
        name="EntryTitle", fontName="Helvetica-Bold",
        fontSize=10 * scale, leading=13 * scale, spaceBefore=6 * scale,
    ))
    styles.add(ParagraphStyle(
        name="EntryMeta", fontName="Helvetica-Oblique",
        fontSize=9 * scale, leading=12 * scale,
        textColor=colors.HexColor("#555555"), spaceAfter=3 * scale,
    ))
    styles.add(ParagraphStyle(
        name="BulletText", fontName="Helvetica",
        fontSize=9.5 * scale, leading=13 * scale,
    ))
    styles.add(ParagraphStyle(
        name="NoteText", fontName="Helvetica-Oblique",
        fontSize=8.5 * scale, leading=12 * scale,
        textColor=colors.HexColor("#666666"), spaceBefore=10 * scale,
    ))
    return styles


def _sanitize_unicode(text: str) -> str:
    if not text:
        return text
    replacements = {
        "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "--",
        "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
        "\u2026": "...", "\u00a0": " ", "\u2022": "-",
    }
    for bad, good in replacements.items():
        text = text.replace(bad, good)
    return text


def _escape(text: str) -> str:
    if not text:
        return ""
    text = _sanitize_unicode(str(text))
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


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
            bullet_items, bulletType="bullet", start="•",
            leftIndent=14, spaceBefore=2, spaceAfter=4,
        ))


def _render_summary(flowables, styles, data):
    if data.get("summary"):
        _section_heading(flowables, styles, "Summary")
        flowables.append(Paragraph(_escape(data["summary"]), styles["BodyText9"]))


def _render_skills(flowables, styles, data):
    if data.get("skills"):
        _section_heading(flowables, styles, "Skills")
        skills_line = " • ".join(_escape(s) for s in data["skills"] if s)
        flowables.append(Paragraph(skills_line, styles["BodyText9"]))


def _render_experience(flowables, styles, data):
    if data.get("experience"):
        _section_heading(flowables, styles, "Experience")
        for entry in data["experience"]:
            title = _escape(entry.get("title", ""))
            company = _escape(entry.get("company", ""))
            dates = _escape(entry.get("dates", ""))
            title_line = f"{title} — {company}" if company else title
            flowables.append(Paragraph(title_line, styles["EntryTitle"]))
            if dates:
                flowables.append(Paragraph(dates, styles["EntryMeta"]))
            _bullets(flowables, styles, entry.get("bullets", []))


def _render_projects(flowables, styles, data):
    if data.get("projects"):
        _section_heading(flowables, styles, "Projects")
        for proj in data["projects"]:
            name = _escape(proj.get("name", ""))
            if name:
                flowables.append(Paragraph(name, styles["EntryTitle"]))
            _bullets(flowables, styles, proj.get("bullets", []))


def _render_education(flowables, styles, data):
    if data.get("education"):
        _section_heading(flowables, styles, "Education")
        for edu in data["education"]:
            degree = _escape(edu.get("degree", ""))
            institution = _escape(edu.get("institution", ""))
            dates = _escape(edu.get("dates", ""))
            line = f"{degree} — {institution}" if institution else degree
            flowables.append(Paragraph(line, styles["EntryTitle"]))
            if dates:
                flowables.append(Paragraph(dates, styles["EntryMeta"]))


def _render_certifications(flowables, styles, data):
    if data.get("certifications"):
        _section_heading(flowables, styles, "Certifications")
        _bullets(flowables, styles, data["certifications"])


SECTION_RENDERERS = {
    "summary": _render_summary,
    "skills": _render_skills,
    "experience": _render_experience,
    "projects": _render_projects,
    "education": _render_education,
    "certifications": _render_certifications,
}


def _build_flowables(resume_data: dict, styles, include_note: bool = True):
    flowables = []
    if resume_data.get("full_name"):
        flowables.append(Paragraph(_escape(resume_data["full_name"]), styles["NameHeader"]))
    if resume_data.get("contact_line"):
        flowables.append(Paragraph(_escape(resume_data["contact_line"]), styles["ContactLine"]))

    order = resume_data.get("section_order") or DEFAULT_ORDER
    order = [k for k in order if k in SECTION_RENDERERS] or DEFAULT_ORDER

    for key in order:
        SECTION_RENDERERS[key](flowables, styles, resume_data)

    if include_note and resume_data.get("improvement_note"):
        flowables.append(Spacer(1, 6))
        flowables.append(Paragraph(f"Note: {_escape(resume_data['improvement_note'])}", styles["NoteText"]))

    return flowables


def _render_pdf(resume_data: dict, scale: float, margin_inch: float, include_note: bool) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=margin_inch * inch,
        rightMargin=margin_inch * inch,
        topMargin=max(0.4, margin_inch - 0.15) * inch,
        bottomMargin=max(0.4, margin_inch - 0.15) * inch,
        title=resume_data.get("full_name", "Resume"),
    )
    styles = _build_styles(scale)
    flowables = _build_flowables(resume_data, styles, include_note=include_note)
    doc.build(flowables)
    return buffer.getvalue()


def generate_ats_pdf(resume_data: dict) -> bytes:
    """
    Renders resume_data into an ATS-friendly PDF, preserving the candidate's
    original section order and shrinking font/margins as needed to fit one page.
    Returns raw PDF bytes.
    """
    last_pdf = None
    for scale, margin in FIT_STEPS:
        pdf_bytes = _render_pdf(resume_data, scale, margin, include_note=True)
        last_pdf = pdf_bytes
        page_count = len(PdfReader(io.BytesIO(pdf_bytes)).pages)
        if page_count <= 1:
            return pdf_bytes

    scale, margin = FIT_STEPS[-1]
    pdf_bytes = _render_pdf(resume_data, scale, margin, include_note=False)
    page_count = len(PdfReader(io.BytesIO(pdf_bytes)).pages)
    if page_count <= 1:
        return pdf_bytes

    return last_pdf
