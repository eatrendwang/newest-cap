import { describe, expect, it } from 'vitest'

import { buildExportHtml, buildExportPayload } from './exportReport'


describe('report export', () => {
  const analysis = {
    sessionId: 'session-1',
    documentName: '<Unsafe Draft>',
    summary: 'Review <this> & that.',
    stats: { totalClaims: 1, totalCitations: 0 },
    claims: [{ text: '<script>alert(1)</script>', warning_level: 'needs_checking' }],
    citations: [],
    warnings: [],
    guidance: ['Read the original source.'],
  }

  it('creates a versioned portable payload', () => {
    const payload = buildExportPayload(analysis)

    expect(payload.format).toBe('almond-verification-report')
    expect(payload.version).toBe(2)
    expect(payload.sessionId).toBe('session-1')
  })

  it('escapes user content in standalone HTML', () => {
    const html = buildExportHtml(analysis)

    expect(html).toContain('&lt;Unsafe Draft&gt;')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('<script>alert(1)</script>')
  })
})
