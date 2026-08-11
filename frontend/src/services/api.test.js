import { beforeEach, describe, expect, it, vi } from 'vitest'

import { checkHealth, loginUser, uploadText } from './api'


function jsonResponse(payload, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: vi.fn().mockResolvedValue(payload),
    text: vi.fn().mockResolvedValue(JSON.stringify(payload)),
  }
}


describe('API service', () => {
  beforeEach(() => {
    global.fetch = vi.fn()
  })

  it('adds the stored bearer token to requests', async () => {
    localStorage.setItem('accesstoken', 'token-123')
    fetch.mockResolvedValue(jsonResponse({ status: 'ok' }))

    await checkHealth()

    expect(fetch).toHaveBeenCalledWith('/health', {
      headers: { Authorization: 'Bearer token-123' },
    })
  })

  it('serializes model and citation style for text uploads', async () => {
    fetch.mockResolvedValue(jsonResponse({ session_id: 'session-1' }))

    await uploadText('Academic text', 'apa', 'openai')

    const options = fetch.mock.calls[0][1]
    expect(JSON.parse(options.body)).toEqual({
      text: 'Academic text',
      citation_style: 'apa',
      llm_provider: 'openai',
    })
  })

  it('dispatches auth-expire and throws a friendly error for 401', async () => {
    const listener = vi.fn()
    window.addEventListener('auth-expire', listener)
    fetch.mockResolvedValue(jsonResponse({}, { ok: false, status: 401 }))

    await expect(loginUser('name', 'password', 'captcha', '4')).rejects.toThrow(
      'Your session has expired',
    )
    expect(listener).toHaveBeenCalledOnce()
  })
})
