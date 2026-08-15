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


class PasswordProtectedPDFError(ValueError):
    pass


def validate_pdf(file_bytes: bytes) -> bool:
    """
    Check if uploaded file is a valid PDF.
    Raises PasswordProtectedPDFError if the PDF is password-protected or encrypted.
    """

    print(f"[DEBUG] validate_pdf: len(file_bytes) = {len(file_bytes) if file_bytes is not None else 'None'}, type = {type(file_bytes)}")
    
    # Check for encryption first
    try:
        with fitz.open(stream=file_bytes, filetype="pdf") as doc:
            if getattr(doc, "needs_pass", 0) > 0 or getattr(doc, "is_encrypted", False):
                raise PasswordProtectedPDFError("This PDF is password-protected")
            if len(doc) > 0:
                try:
                    # Force page access check to see if it triggers decryption error
                    doc[0].get_text()
                except Exception as pe:
                    err_msg = str(pe).lower()
                    if "password" in err_msg or "encrypted" in err_msg or "authenticate" in err_msg or "decrypt" in err_msg:
                        raise PasswordProtectedPDFError("This PDF is password-protected") from pe
    except PasswordProtectedPDFError:
        raise
    except Exception as e:
        err_msg = str(e).lower()
        if "password" in err_msg or "encrypted" in err_msg or "authenticate" in err_msg or "decrypt" in err_msg:
            raise PasswordProtectedPDFError("This PDF is password-protected") from e

    try:
        with fitz.open(stream=file_bytes, filetype="pdf") as doc:
            return len(doc) > 0

    except Exception as e:
        import traceback
        print(f"PDF validation error: {type(e).__name__}: {e}")
        traceback.print_exc()
        return False