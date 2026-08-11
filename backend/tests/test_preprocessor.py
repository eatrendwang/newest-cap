from app.nlp.preprocessor import build_paragraphs, locate_sentence, preprocess


def test_preprocess_preserves_reference_boundary_and_excludes_references():
    text = "First  claim. Second claim.\n\nReferences\nSmith, J. (2021). Source title."

    cleaned, sentences = preprocess(text)

    assert "\n\nReferences\n" in cleaned
    assert sentences == ["First claim.", "Second claim."]


def test_build_paragraphs_stops_at_reference_list():
    text = "One sentence. Another sentence.\n\nA new paragraph.\n\nReferences\nRef entry."

    paragraphs = build_paragraphs(text)

    assert paragraphs == [["One sentence.", "Another sentence."], ["A new paragraph."]]


def test_locate_sentence_normalizes_whitespace_and_allows_substrings():
    paragraphs = [["The result was statistically significant."]]

    assert locate_sentence(paragraphs, "The  result was statistically significant.") == (0, 0)
    assert locate_sentence(paragraphs, "result was statistically significant") == (0, 0)
    assert locate_sentence(paragraphs, "") is None
