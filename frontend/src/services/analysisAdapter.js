import { buildMockBackendPayload } from '../data/mockAnalysisResults'
import { buildCitationReportModel } from './citationReportModel'
import { computeIssueCount } from './reportHistory'

/**
 * Normalize a single claim with Sprint 2 field slots (Phase 1 framework).
 * Missing backend fields become null — UI must hide empty slots gracefully.
 */
export function normalizeClaim(claim) {
  if (!claim) return null
  return {
    ...claim,
    claimType: claim.claim_type ?? claim.claimType ?? null,
    locationLabel:
      claim.location_label ??
      claim.locationLabel ??
      (claim.paragraph_index != null ? `Paragraph ${claim.paragraph_index + 1}` : null),
    paragraphIndex: claim.paragraph_index ?? claim.paragraphIndex ?? null,
    relevance: claim.relevance ?? null,
    startChar: claim.start_char ?? claim.startChar ?? -1,
    endChar: claim.end_char ?? claim.endChar ?? -1,
  }
}

/**
 * Normalize a single citation with Sprint 2 field slots.
 */
export function normalizeCitation(citation) {
  if (!citation) return null
  const existsCrossref = citation.exists_in_crossref
  const existsS2 = citation.exists_in_semantic_scholar
  const sourceUsed =
    citation.source_used ??
    citation.sourceUsed ??
    (existsCrossref === true
      ? 'crossref'
      : existsS2 === true
        ? 'semantic_scholar'
        : existsCrossref === false && existsS2 === false
          ? 'not_found'
          : null)
  const usedFallback =
    citation.used_fallback ??
    citation.usedFallback ??
    (existsCrossref !== true && existsS2 === true)

  return {
    ...citation,
    sourceUsed,
    usedFallback,
    comparisonRows: citation.comparison_rows ?? citation.comparisonRows ?? null,
  }
}

/**
 * Merge POST /api/verify and GET /api/report/{session_id} into one UI model.
 */
export function normalizeAnalysis({
  sessionId,
  documentName,
  sourceText,
  verifyData,
  reportData,
  uploadMeta = null,
  health = null,
  cacheStats = null,
}) {
  const rawClaims = reportData?.claims ?? verifyData?.claims ?? []
  const rawCitations = reportData?.citations ?? verifyData?.citations ?? []
  const claims = rawClaims.map(normalizeClaim)
  const citations = rawCitations.map(normalizeCitation)

  const stats = {
    totalClaims: reportData?.total_claims ?? verifyData?.claims?.length ?? 0,
    claimsWithCitations: reportData?.claims_with_citations ?? 0,
    claimsWithoutCitations: reportData?.claims_without_citations ?? 0,
    totalCitations: reportData?.total_citations ?? verifyData?.citations?.length ?? 0,
    citationsVerified: reportData?.citations_verified ?? 0,
    citationsFlagged: reportData?.citations_flagged ?? 0,
  }

  const userStyle = uploadMeta?.citationStyle ?? uploadMeta?.citation_style ?? null
  const detectedStyle =
    reportData?.detected_style ??
    reportData?.detectedStyle ??
    verifyData?.detected_style ??
    verifyData?.detectedStyle ??
    null

  const citationReport = buildCitationReportModel({
    citations,
    sourceText: sourceText || '',
    claims,
    stats,
    userStyle,
    detectedStyle,
  })

  const analysis = {
    sessionId: sessionId || verifyData?.session_id || reportData?.session_id,
    documentName: documentName || 'Uploaded document',
    sourceText: sourceText || '',
    annotatedText: verifyData?.annotated_text || '',
    summary: reportData?.summary || '',
    stats,
    claims,
    citations,
    warnings: reportData?.warnings ?? verifyData?.warnings ?? [],
    guidance: reportData?.guidance ?? [],
    ...citationReport,
    uploadMeta,
    health,
    cacheStats,
    verifiedAt: new Date().toISOString(),
    detectedStyle: detectedStyle ?? userStyle ?? null,
    styleWarning: reportData?.style_warning ?? reportData?.styleWarning ?? null,
  }

  analysis.issueCount = computeIssueCount(analysis)
  return analysis
}

export function buildMockAnalysis({ text, fileName }) {
  const payload = buildMockBackendPayload({ text, fileName })
  return normalizeAnalysis({
    sessionId: payload.sessionId,
    documentName: payload.documentName,
    sourceText: payload.sourceText,
    verifyData: payload.verify,
    reportData: payload.report,
    uploadMeta: {
      wordCount: payload.sourceText.split(/\s+/).filter(Boolean).length,
      message: 'Mock upload',
      citationStyle: 'apa',
    },
    health: { status: 'ok' },
    cacheStats: { cached_entries: 0, evicted: 0, ttl_seconds: 3600 },
  })
}
