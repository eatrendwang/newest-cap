import pytest

from app.models.schemas import WarningLevel
from app.services import claim_citation_check
from tests.factories import make_citation, make_claim


async def test_lookup_prefers_semantic_scholar_metadata(monkeypatch):
    """Both databases are queried concurrently; SS metadata takes precedence when found."""
    calls = []

    async def semantic_hit(citation):
        calls.append("semantic")
        citation.exists_in_semantic_scholar = True
        citation.title = "SS Title"
        return citation

    async def crossref_lookup(citation):
        calls.append("crossref")
        citation.exists_in_crossref = True
        citation.title = "CR Title"
        return citation

    monkeypatch.setattr(claim_citation_check.semantic_scholar, "lookup_citation", semantic_hit)
    monkeypatch.setattr(claim_citation_check.crossref, "lookup_citation", crossref_lookup)

    result = await claim_citation_check.lookup([make_citation()])

    assert "semantic" in calls
    assert "crossref" in calls
    assert result[0].metadata_source == "Semantic Scholar"
    assert result[0].title == "SS Title"


async def test_lookup_falls_back_to_crossref(monkeypatch):
    async def semantic_miss(citation):
        citation.exists_in_semantic_scholar = False
        return citation

    async def crossref_hit(citation):
        citation.exists_in_crossref = True
        return citation

    monkeypatch.setattr(claim_citation_check.semantic_scholar, "lookup_citation", semantic_miss)
    monkeypatch.setattr(claim_citation_check.crossref, "lookup_citation", crossref_hit)

    result = await claim_citation_check.lookup([make_citation()])

    assert result[0].metadata_source == "Crossref"


@pytest.mark.parametrize(
    ("assessment", "expected_level"),
    [
        ("supports", WarningLevel.ok),
        ("partial", WarningLevel.possible_issue),
        ("mismatch", WarningLevel.needs_checking),
        ("cannot_determine", WarningLevel.possible_issue),
    ],
)
async def test_similarity_assessment_sets_claim_level(monkeypatch, assessment, expected_level):
    citation = make_citation(warning_level=WarningLevel.ok)
    claim = make_claim()
    monkeypatch.setattr(
        claim_citation_check,
        "check_similarity_batch",
        lambda pairs, provider="deepseek": [
            {"assessment": assessment, "message": "Review this relationship."}
            for _ in pairs
        ],
    )

    claims, _ = await claim_citation_check.check([claim], [citation], "openai")

    assert claims[0].warning_level == expected_level
    assert claims[0].warning_message == "Review this relationship."


async def test_citation_warning_level_can_escalate_supported_claim(monkeypatch):
    citation = make_citation(warning_level=WarningLevel.needs_checking)
    monkeypatch.setattr(
        claim_citation_check,
        "check_similarity_batch",
        lambda pairs, provider="deepseek": [
            {"assessment": "supports", "message": "Semantically aligned."}
            for _ in pairs
        ],
    )

    claims, _ = await claim_citation_check.check([make_claim()], [citation])

    assert claims[0].warning_level == WarningLevel.needs_checking
