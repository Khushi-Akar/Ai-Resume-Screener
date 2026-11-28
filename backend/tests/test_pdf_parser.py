from services.pdf_parser import clean_resume_text, validate_pdf


def test_clean_resume_text_removes_page_numbers_and_extra_blank_lines():
    raw_text = """
    John Doe
    Senior Software Engineer



    Skills: Python, FastAPI, Docker
    1

    Experience:
    Tech Corp (2020 - Present)
    2
    Led development of scalable microservices.





    Education:
    B.S. in Computer Science
    3
    """

    cleaned = clean_resume_text(raw_text)

    # 1. Page numbers on standalone lines should be removed
    lines = cleaned.split("\n")
    assert "1" not in lines
    assert "2" not in lines
    assert "3" not in lines

    # 2. Extra blank lines should be collapsed / removed
    assert "\n\n\n" not in cleaned
    assert len(lines) > 0
    # Every line in result is non-empty
    for line in lines:
        assert line.strip() != ""

    # 3. Core content is preserved
    assert "John Doe" in cleaned
    assert "Skills: Python, FastAPI, Docker" in cleaned
    assert "Tech Corp (2020 - Present)" in cleaned
    assert "Education:" in cleaned


def test_validate_pdf_returns_false_for_non_pdf_bytes():
    # Plain text bytes
    assert validate_pdf(b"This is just plain text, definitely not a PDF file.") is False

    # Random binary bytes
    assert validate_pdf(b"\x00\x01\x02\x03\x04\x05\x06\x07\x08\x09") is False

    # Empty bytes
    assert validate_pdf(b"") is False

    # Fake header with invalid payload
    assert validate_pdf(b"%PDF-corrupted-and-invalid-data") is False
