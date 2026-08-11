/**
 * What / Why / How mappings keyed by warning.type (H19AALMOND-23).
 */
export const WARNING_COPY = {
  missing_citation: {
    what: 'This claim appears to have no nearby citation.',
    why: 'Factual claims without a source are harder for readers (and markers) to verify. The tool flags this as needs checking.',
    fixSteps: [
      'Decide whether the claim needs a source or is common knowledge in your field.',
      'Add an in-text citation and a matching reference-list entry.',
      'Re-run verification after you update the text.',
    ],
  },
  reference_issue: {
    what: 'This reference could not be confirmed in scholarly databases.',
    why: 'Crossref and Semantic Scholar returned no match. The citation may be incomplete, mistyped, fabricated, or not indexed.',
    fixSteps: [
      'Search the title, author, and year in Google Scholar or your library database.',
      'Check spelling of author names and the publication year.',
      'If the work exists, add a DOI and correct any metadata errors.',
    ],
  },
  doi_missing: {
    what: 'A DOI may be available but is not present in your reference entry.',
    why: 'DOIs make sources easier to locate and verify. Missing DOIs are treated as a possible issue when other metadata is present.',
    fixSteps: [
      'Look up the work in Crossref or on the publisher’s page.',
      'Add the DOI to your reference-list entry (and update the in-text citation if your style requires it).',
    ],
  },
  claim_mismatch: {
    what: 'The linked citation does not appear to support this claim.',
    why: 'Based on title, authors, and year only, the source looks inconsistent with what the claim asserts (mismatch). This is not a full-text check.',
    fixSteps: [
      'Open the source and confirm whether it backs the specific claim or statistic.',
      'Replace the citation, revise the claim wording, or add a better-matching source.',
    ],
  },
  weak_match: {
    what: 'The citation only partially supports this claim.',
    why: 'The source seems related (partial), but the specific finding may not be clear from metadata alone.',
    fixSteps: [
      'Read the relevant section of the source and confirm the claim.',
      'Narrow the claim or cite a more specific page/section if needed.',
    ],
  },
  default: {
    what: 'This item was flagged for manual review.',
    why: 'Automatic checks could not fully confirm it.',
    fixSteps: [
      'Review the highlighted text and any linked citation.',
      'Verify against the original source before submitting your work.',
    ],
  },
}

export function getWarningCopy(type) {
  if (!type) return WARNING_COPY.default
  return WARNING_COPY[type] || WARNING_COPY.default
}
