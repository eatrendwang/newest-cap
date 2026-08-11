import { describe, expect, it, vi } from 'vitest'

import {
  buildHistoryEntry,
  buildHistoryEntryFromSession,
  computeIssueCount,
  formatHistoryTime,
} from './reportHistory'


describe('reportHistory', () => {
  it('uses the larger of warning count and derived issue count', () => {
    expect(computeIssueCount({
      warnings: [{}, {}],
      stats: { citationsFlagged: 1, claimsWithoutCitations: 3 },
    })).toBe(4)
  })

  it('builds full and lightweight history entries', () => {
    const analysis = {
      sessionId: 'session-1',
      documentName: 'Draft',
      verifiedAt: '2026-08-01T00:00:00Z',
      warnings: [],
      stats: {},
    }
    const full = buildHistoryEntry(analysis)
    const summary = buildHistoryEntryFromSession({
      session_id: 'session-2',
      created_at: '2026-08-01T01:00:00Z',
      word_count: 120,
      citation_style: 'harvard',
    })

    expect(full.analysis).toBe(analysis)
    expect(summary.documentName).toBe('Session (120 words)')
    expect(summary.fromBackend).toBe(true)
  })

  it('formats missing and valid timestamps', () => {
    expect(formatHistoryTime(null)).toEqual({ date: '—', time: '' })
    expect(formatHistoryTime('2026-08-01T00:00:00Z').date).not.toBe('—')
  })
})
