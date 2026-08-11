from app.nlp.output_structurer import citation_pos_in_sentence, structure_output
from tests.factories import make_citation


def test_structure_output_links_same_sentence_citation():
    text = "The intervention improved outcomes (Smith, 2021)."
    citation = make_citation()

    claims, annotated = structure_output(
        text,
        [{"text": text, "needs_citation": True}],
        [citation],
    )

    assert annotated == text
    assert claims[0].citation_ref == citation.id
    assert claims[0].citation_source == "same_sentence"
    assert claims[0].citation_distance == 0
    assert claims[0].start_char == 0


def test_narrative_citation_fallback_uses_author_and_year():
    citation = make_citation(raw_text="(Smith, 2021)")

    position = citation_pos_in_sentence(citation, "Smith (2021) reported a positive result.")

    assert position == 0


def test_structure_output_leaves_unmatched_claim_uncited():
    claims, _ = structure_output(
        "A claim without a source.",
        [{"text": "A claim without a source.", "needs_citation": True}],
        [],
    )

    assert claims[0].has_citation is False
    assert claims[0].citation_ref is None
