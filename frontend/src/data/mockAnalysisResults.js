import { SAMPLE_DOCUMENT } from '../constants/sampleDocument'

function buildAnnotatedHtml(text, claims, citations = []) {
  const spans = []

  for (const claim of claims) {
    if (claim.start_char < 0 || claim.end_char <= claim.start_char) continue
    spans.push({
      start: claim.start_char,
      end: claim.end_char,
      kind: 'claim',
      id: claim.id,
      level: claim.warning_level || 'ok',
      tooltip: claim.warning_message || '',
    })
  }

  for (const citation of citations) {
    const raw = citation.raw_text?.trim()
    if (!raw) continue
    let pos = 0
    while (true) {
      const idx = text.indexOf(raw, pos)
      if (idx === -1) break
      spans.push({
        start: idx,
        end: idx + raw.length,
        kind: 'citation',
        id: citation.id,
        level: citation.warning_level || 'ok',
        tooltip: citation.warning_messages?.join('; ') || citation.title || raw,
      })
      pos = idx + raw.length
    }
  }

  const priority = { claim: 2, citation: 1 }
  const sorted = spans.sort(
    (a, b) =>
      priority[b.kind] - priority[a.kind] ||
      a.start - b.start ||
      b.end - b.start - (a.end - a.start),
  )
  const accepted = []
  for (const span of sorted) {
    if (accepted.some((k) => span.start < k.end && span.end > k.start)) continue
    accepted.push(span)
  }

  accepted.sort((a, b) => b.start - a.start)
  let result = text
  for (const span of accepted) {
    const chunk = result.slice(span.start, span.end)
    if (chunk.includes('<mark')) continue
    const tooltip = (span.tooltip || '').replace(/"/g, '&quot;')
    const mark = `<mark class="doc-hl doc-hl--${span.kind} doc-hl--${span.level}" data-kind="${span.kind}" data-id="${span.id}" data-level="${span.level}" title="${tooltip}">${chunk}</mark>`
    result = result.slice(0, span.start) + mark + result.slice(span.end)
  }
  return result.replace(/\n/g, '<br>')
}

const GUIDANCE = [
  'For each flagged claim, search for the cited source using Google Scholar or your library database.',
  'Check that the cited paper actually exists and that the author/year matches.',
  'Read the relevant section of the cited source and confirm it supports the claim.',
  'If a claim has no citation, consider whether it is general knowledge or needs a source.',
  'Use DOI links (https://doi.org/<DOI>) to access papers directly.',
  'If a reference cannot be found, consider whether it may have been generated incorrectly by an AI tool.',
  'This tool provides guidance only — it is not a definitive detector of errors or misconduct.',
]

/**
 * Mock backend verify + report payloads aligned with FastAPI schemas.
 */
export function buildMockBackendPayload({ text, fileName }) {
  const sourceText = text?.trim() ? text : SAMPLE_DOCUMENT
  const documentName = fileName || 'Pasted text'
  const sessionId = `mock-${Date.now()}`

  const claims = [
    {
      id: 'claim-001',
      text: 'spaced repetition improves long-term retention by up to 80% compared to massed practice',
      sentence:
        'Smith and Jones (2021) demonstrated that spaced repetition improves long-term retention by up to 80% compared to massed practice (p. 142).',
      start_char: sourceText.indexOf('spaced repetition improves'),
      end_char: sourceText.indexOf('spaced repetition improves') + 'spaced repetition improves long-term retention by up to 80% compared to massed practice'.length,
      has_citation: true,
      citation_ref: 'cite-003',
      warning_level: 'needs_checking',
      warning_message: 'Numerical claim — verify the 80% figure against the cited source.',
      // Sprint 2 field slots (Phase 1 mock)
      claim_type: 'factual',
      paragraph_index: 0,
      location_label: 'Introduction, ¶1',
      relevance: 'mismatch',
    },
    {
      id: 'claim-002',
      text: 'retrieval practice produces more learning than elaborative studying with concept mapping',
      sentence:
        'Brown et al. (2014) argued that "retrieval practice produces more learning than elaborative studying with concept mapping" (p. 774).',
      start_char: Math.max(0, sourceText.indexOf('retrieval practice produces')),
      end_char: Math.max(0, sourceText.indexOf('retrieval practice produces')) + 'retrieval practice produces more learning than elaborative studying with concept mapping'.length,
      has_citation: true,
      citation_ref: 'cite-001',
      warning_level: 'possible_issue',
      warning_message: 'Direct quote — confirm wording and page number in the source.',
      claim_type: 'factual',
      paragraph_index: 0,
      location_label: 'Introduction, ¶1',
      relevance: 'partial',
    },
    {
      id: 'claim-003',
      text: 'instructional design should minimise extraneous load to free working-memory capacity for schema formation',
      sentence:
        'Sweller (1988) suggests that instructional design should minimise extraneous load to free working-memory capacity for schema formation.',
      start_char: Math.max(0, sourceText.indexOf('instructional design should')),
      end_char: Math.max(0, sourceText.indexOf('instructional design should')) + 'instructional design should minimise extraneous load to free working-memory capacity for schema formation'.length,
      has_citation: true,
      citation_ref: 'cite-004',
      warning_level: 'possible_issue',
      warning_message: 'Attribution may be broader than the 1988 paper — verify scope.',
      claim_type: 'factual',
      paragraph_index: 1,
      location_label: 'Body, ¶2',
      relevance: 'supports',
    },
  ].filter((c) => c.start_char >= 0)

  const citations = [
    {
      id: 'cite-001',
      raw_text: 'Brown et al. (2014)',
      title: 'Make It Stick: The Science of Successful Learning',
      authors: ['Brown, P. C.', 'Roediger, H. L.', 'McDaniel, M. A.'],
      year: 2014,
      doi: null,
      url: null,
      exists_in_crossref: true,
      exists_in_semantic_scholar: true,
      warning_level: 'possible_issue',
      warning_messages: ['DOI available in Crossref but not included in your reference entry.'],
      source_used: 'crossref',
      used_fallback: false,
      comparison_rows: [
        {
          field: 'Title',
          yours: 'Make It Stick: The Science of Successful Learning',
          retrieved: 'Make It Stick: The Science of Successful Learning',
          status: 'match',
        },
        { field: 'Year', yours: '2014', retrieved: '2014', status: 'match' },
        { field: 'DOI', yours: '—', retrieved: '10.4159/9780674729018', status: 'mismatch' },
      ],
    },
    {
      id: 'cite-002',
      raw_text: 'Kirschner, Sweller, and Clark (2006)',
      title: 'Why Minimal Guidance During Instruction Does Not Work',
      authors: ['Kirschner, P. A.', 'Sweller, J.', 'Clark, R. E.'],
      year: 2006,
      doi: '10.1207/s15326985ep4102_1',
      url: 'https://doi.org/10.1207/s15326985ep4102_1',
      exists_in_crossref: true,
      exists_in_semantic_scholar: true,
      warning_level: 'ok',
      warning_messages: [],
      source_used: 'crossref',
      used_fallback: false,
    },
    {
      id: 'cite-003',
      raw_text: 'Smith and Jones (2021)',
      title: null,
      authors: ['Smith, A.', 'Jones, B.'],
      year: 2021,
      doi: null,
      url: null,
      exists_in_crossref: false,
      exists_in_semantic_scholar: false,
      warning_level: 'needs_checking',
      warning_messages: [
        'No matching record found in Crossref or Semantic Scholar.',
        'No DOI could be resolved for this citation.',
      ],
      source_used: 'not_found',
      used_fallback: false,
    },
    {
      id: 'cite-004',
      raw_text: 'Sweller (1988)',
      title: 'Cognitive load during problem solving: Effects on learning',
      authors: ['Sweller, J.'],
      year: 1988,
      doi: '10.1207/s15516709cog1202_4',
      url: 'https://doi.org/10.1207/s15516709cog1202_4',
      exists_in_crossref: false,
      exists_in_semantic_scholar: true,
      warning_level: 'ok',
      warning_messages: [],
      source_used: 'semantic_scholar',
      used_fallback: true,
    },
  ]

  const warnings = [
    {
      type: 'missing_citation',
      message: 'Claim "spaced repetition improves…" may need direct source verification.',
      level: 'needs_checking',
      location: claims[0]?.sentence || null,
    },
    {
      type: 'reference_issue',
      message: 'Citation "Smith and Jones (2021)" could not be verified in scholarly databases.',
      level: 'needs_checking',
      location: 'Smith and Jones (2021)',
    },
    {
      type: 'doi_missing',
      message: 'Brown et al. (2014) — DOI found in Crossref but not in your text.',
      level: 'possible_issue',
      location: 'Brown et al. (2014)',
    },
  ]

  const claimsWith = claims.filter((c) => c.has_citation).length
  const verified = citations.filter((c) => c.exists_in_crossref || c.exists_in_semantic_scholar).length
  const flagged = citations.filter((c) => c.warning_level !== 'ok').length
  const claimsWithout = claims.length - claimsWith

  const verify = {
    session_id: sessionId,
    claims,
    citations,
    warnings,
    annotated_text: buildAnnotatedHtml(sourceText, claims, citations),
  }

  const report = {
    session_id: sessionId,
    summary:
      flagged <= 2 && claimsWithout <= 1
        ? `${flagged} reference(s) and ${claimsWithout} claim(s) need your attention. Please review the flagged items below.`
        : 'Some claims and references need manual review. See warnings and highlighted text.',
    total_claims: claims.length,
    claims_with_citations: claimsWith,
    claims_without_citations: claimsWithout,
    total_citations: citations.length,
    citations_verified: verified,
    citations_flagged: flagged,
    warnings,
    claims,
    citations,
    guidance: GUIDANCE,
    detected_style: 'APA',
    style_warning: null,
  }

  return { sessionId, documentName, sourceText, verify, report }
}
