/**
 * Phase 1 — Past reports within the same browser session (H19AALMOND-28).
 * In-memory only; no backend persistence.
 */

export function computeIssueCount(analysis) {
  if (analysis?.issueCount != null) return analysis.issueCount
  const warnings = analysis?.warnings?.length ?? 0
  const flagged = analysis?.stats?.citationsFlagged ?? 0
  const without = analysis?.stats?.claimsWithoutCitations ?? 0
  return Math.max(warnings, flagged + without)
}

export function buildHistoryEntry(analysis) {
  const verifiedAt = analysis?.verifiedAt || new Date().toISOString()
  return {
    id: analysis?.sessionId || `history-${Date.now()}`,
    verifiedAt,
    documentName: analysis?.documentName || 'Untitled document',
    issueCount: computeIssueCount(analysis),
    summary: analysis?.summary || '',
    analysis,
  }
}

/** Build a lightweight history entry from a backend session summary (no full analysis). */
export function buildHistoryEntryFromSession(session) {
  const documentName = session.document_name || `Session (${session.word_count} words)`
  return {
    id: session.session_id,
    verifiedAt: session.created_at,
    documentName,
    issueCount: null,
    summary: `Citation style: ${session.citation_style}`,
    citationStyle: session.citation_style || 'auto',
    analysis: null,
    fromBackend: true,
  }
}

export function formatHistoryTime(iso) {
  if (!iso) return { date: '—', time: '' }
  try {
    const d = new Date(iso)
    return {
      date: d.toLocaleDateString(),
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
  } catch {
    return { date: iso, time: '' }
  }
}
