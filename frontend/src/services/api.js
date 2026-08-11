import { buildMockAnalysis, normalizeAnalysis } from './analysisAdapter'

const API_ROOT = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

function endpoint(path) {
  return `${API_ROOT}${path}`
}

export function getApiBaseUrl() {
  return API_ROOT || window.location.origin
}

async function parseJsonResponse(response) {
  if (response.status === 401) {
    window.dispatchEvent(new Event('auth-expire'))
    throw new Error('Your session has expired. Please log in again.')
  }

  if (!response.ok) {
    let detail = await response.text()
    try {
      const json = JSON.parse(detail)
      detail = json.detail || detail
    } catch {
      // keep raw text
    }
    throw new Error(typeof detail === 'string' ? detail : 'Request failed')
  }
  return response.json()
}

async function fetchWithAuth(url, options = {}) {
  const accesstoken = localStorage.getItem('accesstoken')
  const headers = { ...options.headers }
  
  if (accesstoken) {
    headers['Authorization'] = `Bearer ${accesstoken}`
  }
  
  return fetch(url, { ...options, headers })
}

// ======================= Auth endpoints =======================

export async function fetchCaptcha() {
  const response = await fetchWithAuth(endpoint('/auth/captcha'))
  return parseJsonResponse(response)
}

export async function sendCode(email) {
  const response = await fetchWithAuth(endpoint('/auth/sendcode'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  })
  return parseJsonResponse(response)
}

export async function registerUser(email, username, password, verifycode) {
  const response = await fetchWithAuth(endpoint('/auth/register'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, username, password, verifycode })
  })
  return parseJsonResponse(response)
}

export async function loginUser(username, password, captchaid, captchaanswer) {
  const response = await fetchWithAuth(endpoint('/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, captchaid, captchaanswer })
  })
  return parseJsonResponse(response)
}

export async function sendForgotCode(email) {
  const response = await fetchWithAuth(endpoint('/auth/forgot-sendcode'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  })
  return parseJsonResponse(response)
}

export async function resetPassword(email, verifycode, newpassword) {
  const response = await fetchWithAuth(endpoint('/auth/reset-password'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, verifycode, newpassword })
  })
  return parseJsonResponse(response)
}

export async function fetchProfile() {
  const response = await fetchWithAuth(endpoint('/auth/profile'))
  return parseJsonResponse(response)
}

export async function updateProfile({ username, gender, birthday, preferredStyle = 'auto' }) {
  const response = await fetchWithAuth(endpoint('/auth/profile'), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username,
      preferred_style: preferredStyle,
      gender,
      birthday,
    }),
  })
  return parseJsonResponse(response)
}

// ======================= Core endpoints =======================

export async function checkHealth() {
  const response = await fetchWithAuth(endpoint('/health'))
  return parseJsonResponse(response)
}

export async function checkLlmStatus() {
  const response = await fetchWithAuth(endpoint('/api/llm-status'))
  return parseJsonResponse(response)
}

export async function uploadText(text, citationStyle = 'auto', modelProvider = 'deepseek') {
  const response = await fetchWithAuth(endpoint('/api/upload'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 
      text, 
      citation_style: citationStyle,
      llm_provider: modelProvider 
    }),
  })
  return parseJsonResponse(response)
}

export async function uploadFile(file, citationStyle = 'auto', modelProvider = 'deepseek') {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('citation_style', citationStyle)
  formData.append('llm_provider', modelProvider)
  const response = await fetchWithAuth(endpoint('/api/upload-file'), {
    method: 'POST',
    body: formData,
  })
  return parseJsonResponse(response)
}

export async function verifySession(sessionId, modelProvider = 'deepseek') {
  const response = await fetchWithAuth(endpoint('/api/verify'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 
      session_id: sessionId,
      llm_provider: modelProvider 
    }),
  })
  return parseJsonResponse(response)
}

export async function fetchReport(sessionId) {
  const response = await fetchWithAuth(endpoint(`/api/report/${sessionId}`))
  return parseJsonResponse(response)
}

export async function deleteSession(sessionId) {
  const response = await fetchWithAuth(endpoint(`/api/sessions/${sessionId}`), {
    method: 'DELETE',
  })
  return parseJsonResponse(response)
}

export async function fetchCacheStats() {
  const response = await fetchWithAuth(endpoint('/api/cache/stats'))
  return parseJsonResponse(response)
}

export async function fetchSessions(limit = 20, offset = 0) {
  const response = await fetchWithAuth(endpoint(`/api/sessions?limit=${limit}&offset=${offset}`))
  return parseJsonResponse(response)
}

function stripHtml(html) {
  if (!html) return ''
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

export async function submitVerification({ text, file, fileName, citationStyle, modelProvider }) {
  if (USE_MOCK || (!text?.trim() && !file)) {
    await delay(300)
    const analysis = buildMockAnalysis({ text, fileName })
    return {
      sessionId: analysis.sessionId,
      documentName: analysis.documentName,
      textPreview: (text || analysis.sourceText).slice(0, 280),
      analysis,
    }
  }

  const health = await checkHealth()
  let uploadResult

  if (file) {
    uploadResult = await uploadFile(file, citationStyle, modelProvider)
  } else {
    uploadResult = await uploadText(text.trim(), citationStyle, modelProvider)
  }

  const verifyData = await verifySession(uploadResult.session_id, modelProvider)
  const reportData = await fetchReport(uploadResult.session_id)

  let cacheStats = null
  try {
    cacheStats = await fetchCacheStats()
  } catch {
    cacheStats = null
  }

  const sourceText = text?.trim()
    ? text
    : stripHtml(verifyData.annotated_text)

  const analysis = normalizeAnalysis({
    sessionId: uploadResult.session_id,
    documentName: fileName || file?.name || 'Pasted text',
    sourceText,
    verifyData,
    reportData,
    uploadMeta: {
      wordCount: uploadResult.word_count,
      message: uploadResult.message,
      citationStyle: citationStyle || 'auto',
    },
    health,
    cacheStats,
  })

  return {
    sessionId: uploadResult.session_id,
    documentName: analysis.documentName,
    textPreview: sourceText.slice(0, 280),
    analysis,
  }
}

export async function pollVerificationStatus(sessionId) {
  void sessionId
  await delay(800)
  return { status: 'complete', reportId: 'report' }
}

/**
 * Stream verification using SSE.
 * Yields parsed event objects as they arrive.
 * The caller drives the async iteration.
 *
 * @param {{ sessionId: string, modelProvider?: string, onEvent: (evt: object) => void }} opts
 * @returns {Promise<void>} Resolves when the stream ends (step === 'complete' or 'error')
 */
export async function streamVerification({ sessionId, modelProvider = 'deepseek', onEvent }) {
  const accesstoken = localStorage.getItem('accesstoken')
  const headers = { 'Content-Type': 'application/json' }
  if (accesstoken) headers['Authorization'] = `Bearer ${accesstoken}`

  const response = await fetch(endpoint('/api/verify-stream'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ session_id: sessionId, llm_provider: modelProvider }),
  })

  if (response.status === 401) {
    window.dispatchEvent(new Event('auth-expire'))
    throw new Error('Your session has expired. Please log in again.')
  }
  if (!response.ok) {
    let detail = await response.text()
    try { const j = JSON.parse(detail); detail = j.detail || detail } catch { /* raw */ }
    throw new Error(typeof detail === 'string' ? detail : 'Streaming request failed')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const jsonStr = trimmed.slice('data:'.length).trim()
      if (!jsonStr) continue
      try {
        const evt = JSON.parse(jsonStr)
        onEvent(evt)
        if (evt.step === 'complete' || evt.step === 'error') return
      } catch { /* malformed line — skip */ }
    }
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}