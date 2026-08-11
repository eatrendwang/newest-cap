import { describe, expect, it } from 'vitest'

import { normalizeAnalysis, normalizeCitation, normalizeClaim } from './analysisAdapter'


describe('analysisAdapter', () => {
  it('normalizes snake_case claim fields', () => {
    const claim = normalizeClaim({
      id: 'claim-1',
      paragraph_index: 2,
      start_char: 10,
      end_char: 20,
      claim_type: 'statistic',
    })

    expect(claim).toMatchObject({
      claimType: 'statistic',
      locationLabel: 'Paragraph 3',
      paragraphIndex: 2,
      startChar: 10,
      endChar: 20,
    })
  })

  it('derives the citation database source and fallback status', () => {
    const citation = normalizeCitation({
      exists_in_crossref: false,
      exists_in_semantic_scholar: true,
    })

    expect(citation.sourceUsed).toBe('semantic_scholar')
    expect(citation.usedFallback).toBe(true)
  })

  it('merges verification and report payloads into a UI model', () => {
    const analysis = normalizeAnalysis({
      sessionId: 'session-1',
      documentName: 'Draft.docx',
      sourceText: 'A factual claim.',
      verifyData: {
        annotated_text: '<mark>A factual claim.</mark>',
        detected_style: 'apa',
        claims: [{ id: 'claim-1', text: 'A factual claim.' }],
        citations: [],
        warnings: [],
      },
      reportData: {
        total_claims: 1,
        claims_with_citations: 0,
        claims_without_citations: 1,
        total_citations: 0,
        citations_verified: 0,
        citations_flagged: 0,
        warnings: [{ type: 'missing_citation' }],
        guidance: ['Check the source.'],
      },
      uploadMeta: { citationStyle: 'apa' },
    })

    expect(analysis.sessionId).toBe('session-1')
    expect(analysis.stats.claimsWithoutCitations).toBe(1)
    expect(analysis.detectedStyle).toBe('apa')
    expect(analysis.issueCount).toBe(1)
  })
})
