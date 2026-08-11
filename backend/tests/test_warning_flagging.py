from app.models.schemas import WarningLevel
from app.services.warning_flagging import (
    build_citation_warnings,
    flag_citations,
    flag_claims,
    worse,
)
from tests.factories import make_citation, make_claim


def test_worse_never_downgrades_warning_level():
    assert worse(WarningLevel.needs_checking, WarningLevel.ok) == WarningLevel.needs_checking
    assert worse(WarningLevel.ok, WarningLevel.possible_issue) == WarningLevel.possible_issue


def test_missing_claim_citation_creates_warning():
    claim = make_claim(has_citation=False, citation_ref=None)

    claims, warnings = flag_claims([claim])

    assert claims[0].warning_level == WarningLevel.needs_checking
    assert warnings[0].type == "missing_citation"


def test_claim_that_does_not_need_citation_is_not_flagged():
    claim = make_claim(
        needs_citation=False,
        has_citation=False,
        citation_ref=None,
        sentence="This section introduces the next topic.",
    )

    claims, warnings = flag_claims([claim])

    assert claims[0].warning_level == WarningLevel.ok
    assert warnings == []


def test_unmatched_marker_on_optional_claim_is_flagged_for_manual_review():
    claim = make_claim(
        needs_citation=False,
        has_citation=False,
        citation_ref=None,
        sentence="A source reports this result (Smith, 2021).",
    )

    claims, warnings = flag_claims([claim])

    assert claims[0].warning_level == WarningLevel.possible_issue
    assert warnings == []


def test_verified_citation_with_consistent_metadata_is_ok():
    citation = make_citation(
        exists_in_crossref=True,
        exists_in_semantic_scholar=False,
        resolved_metadata={
            "title": "A Reliable Academic Source",
            "year": "2021",
            "authors": ["Smith"],
        },
    )

    flagged = flag_citations([citation], "apa")

    assert flagged[0].warning_level == WarningLevel.ok
    assert flagged[0].metadata_consistent is True


def test_unverified_citation_is_escalated_and_reported():
    citation = make_citation(exists_in_crossref=False, exists_in_semantic_scholar=False)

    flagged = flag_citations([citation], "apa")
    warnings = build_citation_warnings(flagged)

    assert flagged[0].warning_level == WarningLevel.needs_checking
    assert warnings and warnings[0].type == "reference_issue"


def test_metadata_mismatch_is_a_possible_issue():
    citation = make_citation(
        exists_in_crossref=True,
        resolved_metadata={"title": "An Unrelated Paper", "year": "2020", "authors": ["Jones"]},
    )

    flagged = flag_citations([citation], "apa")

    assert flagged[0].metadata_consistent is False
    assert flagged[0].warning_level == WarningLevel.possible_issue
