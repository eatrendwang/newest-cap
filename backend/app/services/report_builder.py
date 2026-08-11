from app.models.schemas import (
    Claim, Citation, VerificationWarning, WarningLevel, ReportResponse,
)


_GUIDANCE = [
    "For each flagged claim, search for the cited source using Google Scholar or your library database.",
    "Check that the cited paper actually exists and that the author/year matches.",
    "Read the relevant section of the cited source and confirm it supports the claim.",
    "If a claim has no citation, consider whether it is general knowledge or needs a source.",
    "Use DOI links (https://doi.org/<DOI>) to access papers directly.",
    "If a reference cannot be found, consider whether it may have been generated incorrectly by an AI tool.",
    "This tool provides guidance only — it is not a definitive detector of errors or misconduct.",
]


def build_report(
    session_id: str,
    claims: list[Claim],
    citations: list[Citation],
    warnings: list[VerificationWarning],
) -> ReportResponse:
    claims_with = sum(1 for c in claims if c.has_citation)
    claims_without = len(claims) - claims_with
    verified = sum(1 for c in citations if c.exists_in_crossref or c.exists_in_semantic_scholar)
    flagged = sum(1 for c in citations if c.warning_level != WarningLevel.ok)

    if flagged == 0 and claims_without == 0:
        summary = "No significant issues were detected. Some items may still need manual review."
    elif flagged <= 2 and claims_without <= 2:
        summary = f"{flagged} reference(s) and {claims_without} claim(s) need your attention. Please review the flagged items below."
    else:
        summary = (
            f"{claims_without} claim(s) are missing citations and {flagged} reference(s) "
            "could not be automatically verified. We recommend carefully reviewing the highlighted items."
        )

    return ReportResponse(
        session_id=session_id,
        summary=summary,
        total_claims=len(claims),
        claims_with_citations=claims_with,
        claims_without_citations=claims_without,
        total_citations=len(citations),
        citations_verified=verified,
        citations_flagged=flagged,
        warnings=warnings,
        claims=claims,
        citations=citations,
        guidance=_GUIDANCE,
    )
