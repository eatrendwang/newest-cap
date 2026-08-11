from app.nlp.file_parser import _clean_pdf_text

def testcleanpdftext():
    inputtext = "deep learn-\ning is fun.\n\nNext paragraph."
    outputtext = _clean_pdf_text(inputtext)

    assert "learning" in outputtext
    assert "deep learning" in outputtext
    assert "learn-\ning" not in outputtext


def test_refs_newlines_preserved():
    text = (
        "Some body text that\nspans multiple lines.\n\n"
        "References\n"
        "Smith, J. (2021). A title. Journal.\n"
        "Jones, B. (2019). Another title. Journal.\n"
    )
    result = _clean_pdf_text(text)
    # body line break merged
    assert "text that spans" in result
    # reference entries must stay on separate lines
    assert "Smith, J. (2021)." in result
    assert "Jones, B. (2019)." in result
    lines = result.splitlines()
    smith_line = next(l for l in lines if "Smith" in l)
    jones_line = next(l for l in lines if "Jones" in l)
    assert smith_line != jones_line
