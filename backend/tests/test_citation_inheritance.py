
from app.services import citation_inheritance
from tests.factories import make_citation, make_claim


async def test_inherits_nearest_plausible_backward_citation(monkeypatch):
    citation = make_citation()
    claim = make_claim(
        text="This study also improved recovery.",
        sentence="This study also improved recovery.",
        has_citation=False,
        citation_ref=None,
    )
    body = "The intervention improved outcomes (Smith, 2021). This study also improved recovery."
    monkeypatch.setattr(
        citation_inheritance,
        "check_continuity_batch",
        lambda items, provider="deepseek": [{"plausible": True, "message": "The topic continues."} for _ in items],
    )

    result = await citation_inheritance.resolve_inheritance([claim], [citation], body)

    assert result[0].citation_ref == citation.id
    assert result[0].citation_source == "inherited_backward"
    assert result[0].citation_distance == 1


async def test_does_not_inherit_implausible_citation(monkeypatch):
    citation = make_citation()
    claim = make_claim(
        sentence="A completely different topic is introduced.",
        text="A completely different topic is introduced.",
        has_citation=False,
        citation_ref=None,
    )
    body = "A source was discussed (Smith, 2021). A completely different topic is introduced."
    monkeypatch.setattr(
        citation_inheritance,
        "check_continuity_batch",
        lambda items, provider="deepseek": [{"plausible": False, "message": "The topic changed."} for _ in items],
    )

    result = await citation_inheritance.resolve_inheritance([claim], [citation], body)

    assert result[0].citation_ref is None
    assert result[0].has_citation is False


def test_forward_candidate_search_stops_after_two_sentences():
    citation = make_citation(raw_text="[1]", authors=None, year=None)
    sentences = ["Claim.", "No source.", "Still no source.", "Late source [1]."]

    candidate = citation_inheritance._find_direction_candidate(sentences, 0, [citation], 1)

    assert candidate is None
