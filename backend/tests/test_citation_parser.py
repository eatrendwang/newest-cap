import pytest

from app.nlp.citation_parser import parse_citations


@pytest.mark.parametrize(
    ("style", "text", "expected_raw"),
    [
        (
            "apa",
            "The method is effective (Smith, 2021).\n\nReferences\n"
            "Smith, J. (2021). A useful method. Testing Journal, 2(1), 1-8.",
            "(Smith, 2021)",
        ),
        (
            "ieee",
            "The method is effective [1].\n\nReferences\n"
            '[1] J. Smith, "A useful method," Testing Journal, 2021.',
            "[1]",
        ),
        (
            "vancouver",
            "The method is effective (1).\n\nReferences\n"
            "1. Smith J. A useful method. Testing Journal. 2021.",
            "(1)",
        ),
    ],
)
def test_reference_first_parser_links_inline_markers(style, text, expected_raw):
    citations, reference_entries, detected_style = parse_citations(text, style)

    assert citations
    assert any(c.raw_text == expected_raw for c in citations)
    assert reference_entries
    assert detected_style == style


def test_parser_supports_narrative_apa_citation():
    text = (
        "Smith (2021) found that the method worked.\n\nReferences\n"
        "Smith, J. (2021). A useful method. Testing Journal, 2(1), 1-8."
    )

    citations, _, _ = parse_citations(text, "apa")

    raws = [citation.raw_text for citation in citations]
    assert "Smith (2021)" in raws
    assert any((c.title or "").startswith("A useful method") for c in citations)


def test_ieee_compact_markers_split_into_singleton_rows():
    """[1, 2] / [3-4] must become one report row per number, not one merged raw string."""
    text = (
        "See prior work [1, 2] and also [3-4].\n\nReferences\n"
        '[1] A. One, "First paper," Conf., 2010.\n'
        '[2] B. Two, "Second paper," Conf., 2011.\n'
        '[3] C. Three, "Third paper," Conf., 2012.\n'
        '[4] D. Four, "Fourth paper," Conf., 2013.\n'
    )
    citations, _, detected = parse_citations(text, "ieee")
    raws = sorted(c.raw_text for c in citations)
    assert detected == "ieee"
    assert raws == ["[1]", "[2]", "[3]", "[4]"]
    assert all(c.title for c in citations)


def test_ieee_unquoted_title_and_compact_only_ref():
    """CS-style unquoted titles still parse; compact-only numbers still get a row."""
    text = (
        "We build on [5, 2].\n\nReferences\n"
        "[1] M. Auli, M. Galley, and G. Zweig. Joint language and translation modeling "
        "with recurrent neural networks. In EMNLP, 2013.\n"
        "[2] D. Bahdanau, K. Cho, and Y. Bengio. Neural machine translation by jointly "
        "learning to align and translate. arXiv preprint arXiv:1409.0473, 2014.\n"
        "[5] K. Cho, B. Merrienboer, and Y. Bengio. Learning phrase representations "
        "using RNN encoder-decoder. In Arxiv preprint, 2014.\n"
    )
    citations, _, _ = parse_citations(text, "ieee")
    by_num = {c.raw_text: c for c in citations}
    assert set(by_num) == {"[1]", "[2]", "[5]"}
    assert "Joint language" in (by_num["[1]"].title or "")
    assert by_num["[1]"].authors and "Auli" in by_num["[1]"].authors
    # [1] never appears inline alone or in a compact group — still listed
    assert by_num["[1]"].year == 2013
    assert by_num["[2]"].raw_text == "[2]"
    assert by_num["[5]"].raw_text == "[5]"


def test_ieee_en_dash_range_expands():
    text = (
        "Ranges matter [1–2].\n\nReferences\n"
        '[1] A. One, "First," J., 2010.\n'
        '[2] B. Two, "Second," J., 2011.\n'
    )
    citations, _, _ = parse_citations(text, "ieee")
    assert sorted(c.raw_text for c in citations) == ["[1]", "[2]"]


def test_apa_glued_references_split_and_keep_same_author_year():
    """PDF-glued APA lines must become one row each; same author+year different titles stay apart."""
    text = (
        "Earlier work (Smith, 2021) and later notes (Jones, 2019).\n\nReferences\n"
        "Smith, J. (2021). First distinct paper about cats. Journal A, 1(1), 1-5. "
        "Jones, A. (2019). An unrelated study of dogs. Journal B, 2(2), 10-20. "
        "Smith, J. (2021). Second distinct paper about birds. Journal C, 3(3), 30-40."
    )
    citations, _, detected = parse_citations(text, "apa")
    assert detected == "apa"
    titles = sorted(c.title or "" for c in citations if c.title)
    assert any("cats" in t for t in titles)
    assert any("dogs" in t for t in titles)
    assert any("birds" in t for t in titles)
    # At least three bibliography-backed works (inline markers may add rows)
    bib_like = [c for c in citations if c.title and len(c.raw_text) > 40]
    assert len(bib_like) >= 2 or len({c.title for c in citations if c.title}) >= 3
    assert len({(c.authors[0] if c.authors else "", c.year, c.title) for c in citations if c.title}) >= 3


def test_harvard_glued_references_split():
    text = (
        "See (Smith 2021) and (Lee 2018).\n\nReferences\n"
        "Smith, J. 2021. First harvard paper title here. Oxford University Press. "
        "Lee, K. 2018. Second harvard paper title here. Cambridge Press."
    )
    citations, _, _ = parse_citations(text, "harvard")
    titles = [c.title or "" for c in citations]
    assert any("First harvard" in t for t in titles)
    assert any("Second harvard" in t for t in titles)


def test_apa_unglue_after_doi_digit_run():
    """Next APA entry glued after a DOI ending in digits (no trailing period) must split."""
    from app.nlp.citation_parser import _parse_author_date_refs, _unglue_author_date_refs

    glued = (
        "Gionfriddo, M. (2011). A remarkable connection between k-permutations "
        "and colourings of graphs. Journal of Interdisciplinary Mathematics. "
        "https://doi.org/10.1080/09720502.2011.10700737 "
        "Gonzalez, A., Munoz-Escolano, J. M., & Oller-Marcen, A. M. (2019). "
        "Presencia de la teoria de grafos en la ensenanza. In Proceedings (p. 622)."
    )
    unglued = _unglue_author_date_refs(glued)
    assert "\nGonzalez, A." in unglued or unglued.startswith("Gionfriddo") and "\nGonzalez" in unglued
    refs = _parse_author_date_refs(glued)
    titles = [r.title or "" for r in refs]
    assert any("remarkable connection" in t for t in titles)
    assert any("Presencia" in t or "teoria" in t.lower() or "grafos" in t.lower() for t in titles)
    assert len(refs) >= 2


def test_inline_fallback_ignores_plain_numbered_lists():
    text = "Steps include:\n1. Collect data.\n2. Analyse results.\nThe result follows (Smith, 2021)."

    citations, _, _ = parse_citations(text, "auto")

    assert all(citation.raw_text not in {"1", "2"} for citation in citations)
    assert any("Smith" in citation.raw_text for citation in citations)
