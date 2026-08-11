/** Backend WarningLevel enum values — UI uses only these three colours. */
export const WARNING_LEVELS = {
  OK: 'ok',
  POSSIBLE_ISSUE: 'possible_issue',
  NEEDS_CHECKING: 'needs_checking',
}

export const WARNING_LEVEL_META = {
  ok: { label: 'No issue detected', badge: 'ok' },
  possible_issue: { label: 'Possible issue', badge: 'check' },
  needs_checking: { label: 'Needs checking', badge: 'error' },
}

/** Short copy for DocumentPanel legend hover. */
export const WARNING_LEVEL_SHORT = {
  ok: {
    claims: 'Citation metadata appears to fully support this claim.',
    citations: 'Found in Crossref or Semantic Scholar with enough metadata.',
  },
  possible_issue: {
    claims: 'Citation is related but may only partially support the claim.',
    citations: 'Minor gaps — e.g. missing year, or limited title/DOI metadata.',
  },
  needs_checking: {
    claims: 'No citation linked, or the citation does not appear to match the claim.',
    citations: 'Not found in Crossref or Semantic Scholar — verify manually.',
  },
}

/**
 * Detailed Help-page explanations (Claims + Citations).
 * Maps from LLM relevance: supports→ok, partial→possible_issue, mismatch→needs_checking.
 */
export const WARNING_LEVEL_DETAIL = {
  ok: {
    label: 'No issue detected (green)',
    claims:
      'The linked citation’s title, authors, and year look consistent with what the claim asserts (supports). The tool judges metadata plausibility — not a full reading of the paper.',
    citations:
      'The citation was located in Crossref or Semantic Scholar, has a publication year, and has enough metadata to treat it as verified for learning support.',
  },
  possible_issue: {
    label: 'Possible issue (yellow)',
    claims:
      'The citation is related but only partially backs the claim (partial) — for example the source exists, but a specific statistic or finding may not be clear from metadata alone. Double-check the source yourself.',
    citations:
      'Something minor is missing: no publication year, or limited metadata (no title and no DOI), but the reference was not outright unverifiable.',
  },
  needs_checking: {
    label: 'Needs checking (red)',
    claims:
      'Triggered in two cases: (1) the claim has no citation nearby, or (2) it has a citation but metadata suggests a mismatch (different topic, authors, or year). Manual review is recommended.',
    citations:
      'The reference could not be located in either Crossref or Semantic Scholar. It may not exist or may be incorrectly cited — verify manually before relying on it.',
  },
}

export const WARNING_LEVEL_LEGEND = [
  { label: 'Needs checking', level: 'needs_checking' },
  { label: 'Possible issue', level: 'possible_issue' },
  { label: 'No issue detected', level: 'ok' },
]

export const SEVERITY_FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'needs_checking', label: 'Needs checking' },
  { value: 'possible_issue', label: 'Possible issue' },
  { value: 'ok', label: 'No issue detected' },
]

export function getWarningMeta(level) {
  return WARNING_LEVEL_META[level] || WARNING_LEVEL_META.ok
}

export function getWarningShortCopy(level, scope = 'claims') {
  const entry = WARNING_LEVEL_SHORT[level]
  if (!entry) return ''
  return entry[scope] || entry.claims || ''
}

export function getWarningDetailCopy(level) {
  return WARNING_LEVEL_DETAIL[level] || WARNING_LEVEL_DETAIL.ok
}
