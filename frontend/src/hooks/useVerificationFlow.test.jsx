import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useVerificationFlow } from './useVerificationFlow'
import * as api from '../services/api'

vi.mock('../services/api', () => ({
  uploadText: vi.fn(),
  uploadFile: vi.fn(),
  streamVerification: vi.fn(),
  fetchReport: vi.fn(),
  checkHealth: vi.fn(),
  fetchCacheStats: vi.fn(),
}))

vi.mock('../services/analysisAdapter', () => ({
  normalizeAnalysis: vi.fn(() => ({ claims: [], citations: [], warnings: [] })),
  normalizeClaim: vi.fn((c) => c),
  normalizeCitation: vi.fn((c) => c),
}))

describe('useVerificationFlow', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('completes the animated API flow and exposes preview data', async () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()

    api.uploadText.mockResolvedValue({ session_id: 'sess-1', word_count: 10, message: 'ok' })
    api.streamVerification.mockImplementation(async ({ onEvent }) => {
      onEvent({ step: 'preprocess' })
      onEvent({ step: 'citations_parsed', citations: [], detected_style: 'apa' })
      onEvent({ step: 'citations_verified', citations: [] })
      onEvent({ step: 'claims_ready', claims: [{ id: 'claim-1', text: 'test claim' }], warnings: [] })
      onEvent({
        step: 'complete',
        claims: [{ id: 'claim-1', text: 'test claim' }],
        citations: [],
        warnings: [],
        annotated_text: '',
        detected_style: 'apa',
      })
    })
    api.fetchReport.mockResolvedValue(null)
    api.checkHealth.mockResolvedValue(null)
    api.fetchCacheStats.mockRejectedValue(new Error('optional'))

    const { result } = renderHook(() => useVerificationFlow({ onComplete }))

    let running
    act(() => {
      running = result.current.run({ text: 'Text', citationStyle: 'apa', modelProvider: 'deepseek' })
    })
    await act(async () => {
      await vi.runAllTimersAsync()
      await running
    })

    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'sess-1', documentName: 'Pasted text' })
    )
    expect(result.current.progressPercent).toBe(100)
    expect(result.current.partialClaims).toHaveLength(1)
  })

  it('moves to the error phase when the API rejects', async () => {
    vi.useFakeTimers()
    api.uploadText.mockRejectedValue(new Error('offline'))
    const onError = vi.fn()
    const { result } = renderHook(() => useVerificationFlow({ onError }))

    let running
    act(() => {
      running = result.current.run({ text: 'Text' })
    })
    await act(async () => {
      await vi.runAllTimersAsync()
      await running
    })

    expect(result.current.phase).toBe('error')
    expect(onError).toHaveBeenCalled()
  })
})
