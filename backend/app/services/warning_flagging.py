import re
import difflib
from app.models.schemas import Claim, Citation, VerificationWarning, WarningLevel

_SEVERITY = {WarningLevel.ok: 0, WarningLevel.possible_issue: 1, WarningLevel.needs_checking: 2}

# Matches any citation-like marker in a sentence: (Author, Year), Author (Year),
# [N], author-page forms like (Barrie 113), or bare year forms like (2004, p.49).
_CITATION_MARKER = re.compile(
    r'\([A-Z][a-zA-Zé\-].*?\d+[a-z]?\)'                                      # (Author, Year) or (Author 113)
    r'|[A-Z][a-zA-Zé\-]+.*?\(\d{4}[a-z]?\)'                                  # Narrative: Author (Year)
    r'|\[\d+\]'                                                                 # IEEE [N]
    r'|\(\d{4}[a-z]?(?:,\s*(?:pp?\.)?\s*\d+(?:[–\-]\d+)?)?\)'               # (Year) or (Year, p.N) or (Year, pp.N-M)
)


def worse(a: WarningLevel, b: WarningLevel) -> WarningLevel:
    """Escalation-only combine: returns whichever level is more severe."""
    return a if _SEVERITY[a] >= _SEVERITY[b] else b


# ── Claims ──────────────────────────────────────────────────────────────────

def flag_claims(claims: list[Claim]) -> tuple[list[Claim], list[VerificationWarning]]:
    """
    Final pass over claims, run AFTER structure_output (same-sentence
    matching), citation_inheritance.resolve_inheritance (backward/forward
    matching), and claim_citation_check.check (LLM support assessment
    combined with citation level).

    By this point, every claim that ended up linked to a citation already
    has its final warning_level set. This function only handles the
    remaining case: a claim that genuinely needs a citation and has none.

    Claims the extractor marked as not needing a citation (needs_citation
    = False) are left untouched and never generate a warning.
    """
    warnings: list[VerificationWarning] = []
    for claim in claims:
        if not claim.needs_citation:
            # LLM said no citation needed, but if the sentence contains a
            # citation-like marker that we couldn't match, flag for review.
            if not claim.citation_ref and _CITATION_MARKER.search(claim.sentence or ''):
                claim.warning_level = WarningLevel.possible_issue
                claim.warning_message = (
                    "A citation marker was detected in this sentence but could not be "
                    "matched to a reference list entry — please verify manually."
                )
            continue
        if not claim.citation_ref:
            claim.warning_level = WarningLevel.needs_checking
            claim.warning_message = "This claim may need a citation — please check whether it is supported by a source."
            warnings.append(VerificationWarning(
                type="missing_citation",
                message=f'Claim "{claim.text[:80]}..." has no citation.',
                level=WarningLevel.needs_checking,
                location=claim.sentence[:100],
            ))
    return claims, warnings


# ── Citations: style-consistency check ───────────────────────────────────────

_STYLE_PATTERNS = {
    "ieee": re.compile(r'^\[\d+\]$'),
    "apa": re.compile(r'^\([A-Z][a-zA-Zé\-]+.*?\d{4}[a-z]?(?:,\s*(?:pp?\.)?\s*\d+(?:[–\-]\d+)?)?\)$'),
    "harvard": re.compile(r'^\([A-Z][a-zA-Zé\-]+.*?\d{4}[a-z]?(?:,\s*(?:pp?\.)?\s*\d+(?:[–\-]\d+)?)?\)$'),
    "mla": re.compile(r'^\([A-Z][a-zA-Zé\-]+(?:\s+et\s+al\.?)?(?:\s+(?:pp?\.\s*)?\d+(?:[–\-]\d+)?)?\)$'),
    "chicago_author_date": re.compile(r'^\([A-Z][a-zA-Zé\-]+.*?\d{4}[a-z]?(?:,\s*\d+)?\)$'),
    "chicago_notes_biblio": re.compile(r'^[⁰¹²³⁴⁵⁶⁷⁸⁹]+$|^\^\d+$'),
    "vancouver": re.compile(r'^\(\d+(?:\s*[,\-]\s*\d+)*\)$'),
}
_NARRATIVE_SHAPE = re.compile(r'\(\d{4}[a-z]?(?:,\s*(?:pp?\.)?\s*\d+(?:[–\-]\d+)?)?\)\s*$')


def _style_consistent(cit: Citation, citation_style: str) -> bool:
    """
    Best-effort check that a citation's in-text marker matches the shape
    expected for the selected referencing style. Narrative-form citations
    (e.g. "Smith (2021)") are accepted for APA/Harvard as well as the
    parenthetical form. When citation_style is 'auto', any recognised
    shape is accepted.

    This is a shape/pattern check, not a full style-guide validator — it
    catches gross mismatches (e.g. an IEEE-numbered document that also has
    stray APA-style parenthetical citations) rather than fine punctuation
    details.
    """
    raw = cit.raw_text.strip()

    if citation_style in _STYLE_PATTERNS:
        if _STYLE_PATTERNS[citation_style].match(raw):
            return True
        if citation_style in ("apa", "harvard") and _NARRATIVE_SHAPE.search(raw):
            return True
        return False

    # auto — accept if it matches any known style
    return (
        any(p.match(raw) for p in _STYLE_PATTERNS.values())
        or bool(_NARRATIVE_SHAPE.search(raw))
    )


# ── Citations: metadata-consistency and spelling checks ─────────────────────
#
# NOTE — integration point: these compare the locally-parsed reference
# metadata against `citation.resolved_metadata`, a dict expected to be
# populated by the external lookup step (crossref.py / semantic_scholar.py)
# with whatever title/year/authors the matching database record actually
# returned. That population is NOT part of this patch, since those two
# modules' current implementations weren't available to update safely.
# Until resolved_metadata is populated, both checks return None (unknown)
# and are skipped rather than silently failing.

def _metadata_consistent(cit: Citation) -> bool | None:
    if not cit.resolved_metadata:
        return None
    resolved_title = (cit.resolved_metadata.get("title") or "").strip().lower()
    local_title = (cit.title or "").strip().lower()
    if resolved_title and local_title:
        # Word-level overlap: more robust than character ratio against subtitle
        # variations and Crossref returning short-form book titles.
        resolved_words = {w for w in re.findall(r'[a-z]+', resolved_title) if len(w) > 2}
        local_words = {w for w in re.findall(r'[a-z]+', local_title) if len(w) > 2}
        if resolved_words and local_words:
            overlap = len(resolved_words & local_words)
            shorter = min(len(resolved_words), len(local_words))
            if overlap / shorter < 0.9:
                return False
    resolved_year = cit.resolved_metadata.get("year")
    if resolved_year and cit.year and int(resolved_year) != int(cit.year):
        return False
    # Author check: at least one local last name must appear in the resolved author list.
    resolved_authors = [a.lower() for a in (cit.resolved_metadata.get("authors") or []) if a]
    local_authors = [a.lower() for a in (cit.authors or []) if a]
    if resolved_authors and local_authors:
        resolved_str = " ".join(resolved_authors)
        if not any(la in resolved_str for la in local_authors):
            return False
    return True


def _spelling_ok(cit: Citation) -> bool | None:
    """
    Flags a likely typo when the locally-typed title is CLOSE to but not
    the same as the resolved title (a near miss) — distinct from an
    outright mismatch, which _metadata_consistent already catches.
    """
    if not cit.resolved_metadata:
        return None
    resolved_title = (cit.resolved_metadata.get("title") or "").strip().lower()
    local_title = (cit.title or "").strip().lower()
    if not resolved_title or not local_title:
        return None
    ratio = difflib.SequenceMatcher(None, resolved_title, local_title).ratio()
    near_miss = 0.6 <= ratio < 0.98
    return not near_miss


def flag_citations(citations: list[Citation], citation_style: str = "auto") -> list[Citation]:
    """
    Sets each citation's base warning_level from database verification results:

      No issue:       found in Crossref/Semantic Scholar AND metadata consistent
                      (or unverified — resolved_metadata unpopulated). A missing
                      DOI is informational only and does not affect severity.
      Possible issue: metadata explicitly mismatches the database record; or the
                      lookup could not be attempted (no title/doi to search with).
      Needs checking: explicitly not found in either database.

    Must run BEFORE claim_citation_check.check(), since claim-level
    warnings depend on each linked citation's finalized level.
    """
    for cit in citations:
        issues: list[str] = []

        found = cit.exists_in_crossref is True or cit.exists_in_semantic_scholar is True
        not_found = cit.exists_in_crossref is False and cit.exists_in_semantic_scholar is False

        consistent = _metadata_consistent(cit)
        cit.metadata_consistent = consistent

        if found and consistent is not False:
            # Found in DB, metadata consistent or unverifiable — ok.
            # Missing DOI is a formatting note, not a factual issue.
            pass  # warning_level stays ok
        elif not_found:
            issues.append("Could not locate this reference in Crossref or Semantic Scholar — it may be worth checking manually.")
            cit.warning_level = WarningLevel.needs_checking
        else:
            if not found:
                issues.append("Could not verify this reference against academic databases.")
            if consistent is False:
                issues.append("The reference details don't fully match the database record — please double-check the title and year.")
            cit.warning_level = worse(cit.warning_level, WarningLevel.possible_issue)

        cit.warning_messages = issues
    return citations


def apply_cannot_determine_to_citation(cit: Citation, message: str) -> None:
    """
    Escalates a citation to Possible Issue when at least one claim linked
    to it came back with an LLM assessment of cannot_determine.
    Escalation-only (per worse()) and adds the explanatory message once.

    Called from claim_citation_check.check(), after flag_citations() has
    already produced the citation's base level, and before that citation's
    finalized level is used to compute any linked claim's own level.
    """
    cit.warning_level = worse(cit.warning_level, WarningLevel.possible_issue)
    if message and message not in cit.warning_messages:
        cit.warning_messages.append(message)


def build_citation_warnings(citations: list[Citation]) -> list[VerificationWarning]:
    """
    Converts each citation's accumulated warning_messages into report-level
    VerificationWarning entries. Run at the END of the pipeline (after
    flag_citations AND any cannot_determine escalation from check()), so
    escalation messages added late are still included in the report.
    """
    warnings: list[VerificationWarning] = []
    for cit in citations:
        for msg in cit.warning_messages:
            warnings.append(VerificationWarning(
                type="reference_issue",
                message=msg,
                level=cit.warning_level,
                location=cit.raw_text[:100],
            ))
    return warnings
