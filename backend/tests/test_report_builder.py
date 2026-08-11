from app.models.schemas import WarningLevel
from app.services.report_builder import build_report
from tests.factories import make_citation, make_claim


def test_report_builder_calculates_summary_statistics():
    claims = [make_claim(), make_claim(id="claim-2", has_citation=False, citation_ref=None)]
    citations = [make_citation(exists_in_crossref=True)]

    report = build_report("session-1", claims, citations, [])

    assert report.total_claims == 2
    assert report.claims_with_citations == 1
    assert report.claims_without_citations == 1
    assert report.citations_verified == 1
    assert report.guidance


def test_report_builder_counts_flagged_citations():
    citation = make_citation(warning_level=WarningLevel.needs_checking)

    report = build_report("session-1", [make_claim()], [citation], [])

    assert report.citations_flagged == 1
    assert "attention" in report.summary
