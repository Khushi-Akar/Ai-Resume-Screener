import fitz
import re


def extract_text_from_pdf(file_bytes: bytes) -> str:
    """
    Extract clean text from PDF bytes.
    """

    with fitz.open(stream=file_bytes, filetype="pdf") as doc:
        pages = []

        for page in doc:
            pages.append(page.get_text("text"))

    raw_text = "\n".join(pages)

    return clean_resume_text(raw_text)


def clean_resume_text(text: str) -> str:
    """
    Remove noise from extracted resume text.
    """

    text = re.sub(r"\n{3,}", "\n\n", text)
    text = re.sub(r" {2,}", " ", text)

    # Remove standalone page numbers
    text = re.sub(r"^\d+$", "", text, flags=re.MULTILINE)

    lines = [line.strip() for line in text.split("\n")]
    lines = [line for line in lines if line]

    return "\n".join(lines)


def validate_pdf(file_bytes: bytes) -> bool:
    """
    Check if uploaded file is a valid PDF.
    """

    print(f"[DEBUG] validate_pdf: len(file_bytes) = {len(file_bytes) if file_bytes is not None else 'None'}, type = {type(file_bytes)}")
    try:
        with fitz.open(stream=file_bytes, filetype="pdf") as doc:
            return len(doc) > 0

    except Exception as e:
        import traceback
        print(f"PDF validation error: {type(e).__name__}: {e}")
        traceback.print_exc()
        return False