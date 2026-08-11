import asyncio
from app.models.schemas import Claim, Citation, WarningLevel
from app.external import crossref, semantic_scholar
from app.nlp.similarity_checker import check_similarity_batch
from app.services.warning_flagging import worse
from app.repositories.log_repo import verify_logger

_ASSESSMENT_LEVEL = {
    "supports": WarningLevel.ok,
    "partial": WarningLevel.possible_issue,
    "mismatch": WarningLevel.needs_checking,
    "cannot_determine": WarningLevel.possible_issue,
}


async def verify_citation(c: Citation) -> Citation:
    """Look up in both databases concurrently; prefer Semantic Scholar metadata."""
    c_ss = c.model_copy()
    c_cr = c.model_copy()

    await asyncio.gather(
        semantic_scholar.lookup_citation(c_ss),
        crossref.lookup_citation(c_cr),
        return_exceptions=True,
    )

    ss_found = bool(getattr(c_ss, 'exists_in_semantic_scholar', False))
    cr_found = bool(getattr(c_cr, 'exists_in_crossref', False))

    if ss_found:
        c.exists_in_semantic_scholar = True
        if c_ss.title: c.title = c_ss.title
        if c_ss.year: c.year = c_ss.year
        if c_ss.db_authors: c.db_authors = c_ss.db_authors
        c.metadata_source = 'Semantic Scholar'
        # Enrich with CrossRef DOI/URL if also found there
        if cr_found:
            c.exists_in_crossref = True
            c.doi = c.doi or c_cr.doi
            c.url = c.url or c_cr.url
            c.resolved_metadata = c.resolved_metadata or c_cr.resolved_metadata
        else:
            c.exists_in_crossref = c_cr.exists_in_crossref
    elif cr_found:
        c.exists_in_crossref = True
        c.exists_in_semantic_scholar = c_ss.exists_in_semantic_scholar
        if c_cr.title: c.title = c_cr.title
        if c_cr.year: c.year = c_cr.year
        if c_cr.db_authors: c.db_authors = c_cr.db_authors
        if c_cr.doi: c.doi = c_cr.doi
        if c_cr.url: c.url = c_cr.url
        if c_cr.resolved_metadata: c.resolved_metadata = c_cr.resolved_metadata
        c.metadata_source = 'Crossref'
    else:
        c.exists_in_semantic_scholar = getattr(c_ss, 'exists_in_semantic_scholar', False)
        c.exists_in_crossref = getattr(c_cr, 'exists_in_crossref', False)
        c.metadata_source = 'Not found in checked databases'

    return c


async def lookup(citations: list[Citation]) -> list[Citation]:
    if not citations:
        return []
    result = list(await asyncio.gather(*[verify_citation(c) for c in citations]))
    verified = sum(1 for c in result if getattr(c, 'exists_in_crossref', False) or getattr(c, 'exists_in_semantic_scholar', False))
    verify_logger.info("external lookup done citations=%d verified=%d", len(result), verified)
    return result


async def check_single(claim: Claim, citation: Citation, llm_provider: str = "deepseek") -> Claim:
    """Assess a single claim-citation pair. Mutates and returns claim."""
    context_parts = []
    if citation.title:
        context_parts.append(f"Title: {citation.title}")
    if citation.authors:
        context_parts.append(f"Authors: {citation.authors}")
    if citation.year:
        context_parts.append(f"Year: {citation.year}")
    citation_text = " ".join(context_parts) if context_parts else citation.raw_text

    loop = asyncio.get_running_loop()
    try:
        results = await loop.run_in_executor(
            None, check_similarity_batch, [{"claim": claim.text, "citation": citation_text}], llm_provider
        )
        result = results[0] if results else None
    except Exception as e:
        verify_logger.warning("single similarity check failed error=%s", e)
        result = None

    citation_level = citation.warning_level
    if not result:
        claim.warning_level = worse(claim.warning_level, citation_level)
    else:
        assessment = result.get("assessment", "cannot_determine")
        level = _ASSESSMENT_LEVEL.get(assessment, WarningLevel.possible_issue)
        claim.warning_level = worse(level, citation_level)
        claim.warning_message = result.get("message")
    return claim


async def check(claims: list[Claim], citations: list[Citation], llm_provider: str = "deepseek") -> tuple[list[Claim], list[Citation]]:
    by_id = {c.id: c for c in citations}

    # Collect all claim-citation pairs that need LLM assessment
    pairs_to_assess: list[tuple[Claim, Citation, str, str]] = []
    for claim in claims:
        if not claim.citation_ref:
            continue
        matched = by_id.get(claim.citation_ref)
        if not matched:
            continue
        context_parts = []
        if matched.title:
            context_parts.append(f"Title: {matched.title}")
        if matched.authors:
            context_parts.append(f"Authors: {matched.authors}")
        if matched.year:
            context_parts.append(f"Year: {matched.year}")
        citation_text = " ".join(context_parts) if context_parts else matched.raw_text
        pairs_to_assess.append((claim, matched, claim.text, citation_text))

    # Single batched LLM call for all pairs
    if pairs_to_assess:
        loop = asyncio.get_running_loop()
        batch_input = [{"claim": p[2], "citation": p[3]} for p in pairs_to_assess]
        try:
            results = await loop.run_in_executor(
                None, check_similarity_batch, batch_input, llm_provider
            )
        except Exception as e:
            verify_logger.warning("batch similarity check failed error=%s", e)
            results = [None] * len(pairs_to_assess)

        for (claim, matched, _, _), result in zip(pairs_to_assess, results):
            citation_level = matched.warning_level
            if not result:
                claim.warning_level = worse(claim.warning_level, citation_level)
                continue
            assessment = result.get("assessment", "cannot_determine")
            level_from_assessment = _ASSESSMENT_LEVEL.get(assessment, WarningLevel.possible_issue)
            claim.warning_level = worse(level_from_assessment, citation_level)
            claim.warning_message = result.get("message")
    else:
        # No pairs to assess — still propagate citation warning levels
        for claim in claims:
            matched = by_id.get(claim.citation_ref)
            if matched:
                claim.warning_level = worse(claim.warning_level, matched.warning_level)

    return claims, citations
