import { useCallback, useRef, useState } from 'react'
import { uploadText, uploadFile, streamVerification, fetchReport, checkHealth, fetchCacheStats } from '../services/api'
import { normalizeAnalysis, normalizeClaim, normalizeCitation } from '../services/analysisAdapter'

const LONG_WAIT_MS = 10000
const CITATION_ITEM_DELAY = 90   // ms between each citation appearing
const CLAIM_ITEM_DELAY    = 45   // ms between each claim appearing
const AFTER_ITEMS_BUFFER  = 60   // extra ms to wait after last item before batch events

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

export const STREAM_PHASES = [
  { id: 'uploading',          label: 'Uploading document' },
  { id: 'preprocessing',      label: 'Parsing text' },
  { id: 'citations_parsed',   label: 'Citations identified' },
  { id: 'citations_verified', label: 'References verified' },
  { id: 'claims_ready',       label: 'Claims analysed' },
  { id: 'complete',           label: 'Report ready' },
]

export function useVerificationFlow({ onComplete, onError }) {
  const [phase, setPhase]             = useState('idle')
  const [streamPhase, setStreamPhase] = useState(null)
  const [documentName, setDocumentName] = useState('')
  const [textPreview, setTextPreview]   = useState('')
  const [sourceText, setSourceText]     = useState('')
  const [showLongWaitMessage, setShowLongWaitMessage] = useState(false)

  // Partial results populated incrementally as SSE events arrive
  const [partialCitations, setPartialCitations]   = useState(null)
  const [verifiedCitations, setVerifiedCitations] = useState(null)
  const [partialClaims, setPartialClaims]         = useState(null)
  const [partialWarnings, setPartialWarnings]     = useState(null)
  const [pendingCitationIds, setPendingCitationIds] = useState(new Set())
  const [wordCount, setWordCount] = useState(0)
  const [pipelineStartMs, setPipelineStartMs] = useState(0)

  const cancelledRef     = useRef(false)
  // Tracks the absolute timestamp when the last queued display item fires.
  // Used to stagger item appearances even when events arrive in a burst.
  const nextItemFireAt   = useRef(0)

  // Schedule a display-item state update with guaranteed minimum spacing.
  // Each call advances the timeline by `delay` ms from the current tail.
  function scheduleItem(fn, delay) {
    const now = Date.now()
    nextItemFireAt.current = Math.max(nextItemFireAt.current, now) + delay
    const wait = nextItemFireAt.current - now
    setTimeout(() => {
      if (cancelledRef.current) return
      fn()
    }, wait)
  }

  // Schedule a batch/phase event to fire after the item queue drains.
  function scheduleAfterItems(fn) {
    const now = Date.now()
    const wait = Math.max(0, nextItemFireAt.current - now) + AFTER_ITEMS_BUFFER
    setTimeout(() => {
      if (cancelledRef.current) return
      fn()
    }, wait)
  }

  const reset = useCallback(() => {
    cancelledRef.current = true
    nextItemFireAt.current = 0
    setPhase('idle')
    setStreamPhase(null)
    setDocumentName('')
    setTextPreview('')
    setSourceText('')
    setShowLongWaitMessage(false)
    setPartialCitations(null)
    setVerifiedCitations(null)
    setPartialClaims(null)
    setPartialWarnings(null)
    setPendingCitationIds(new Set())
    setWordCount(0)
    setPipelineStartMs(0)
  }, [])

  const run = useCallback(
    async ({ text, file, fileName, citationStyle, modelProvider }) => {
      cancelledRef.current = false
      nextItemFireAt.current = 0
      setPhase('running')
      setStreamPhase('uploading')
      setPartialCitations(null)
      setVerifiedCitations(null)
      setPartialClaims(null)
      setPartialWarnings(null)
      setPendingCitationIds(new Set())
      setWordCount(0)
      setPipelineStartMs(0)
      setShowLongWaitMessage(false)

      const docName = fileName || file?.name || 'Pasted text'
      setDocumentName(docName)
      if (text) setTextPreview(text.slice(0, 280))
      const longWaitTimer = setTimeout(() => {
        if (!cancelledRef.current) setShowLongWaitMessage(true)
      }, LONG_WAIT_MS)

      try {
        let uploadResult
        if (file) {
          uploadResult = await uploadFile(file, citationStyle, modelProvider)
        } else {
          uploadResult = await uploadText(text.trim(), citationStyle, modelProvider)
        }
        if (cancelledRef.current) return

        setSourceText(uploadResult.source_text || text || '')
        setWordCount(uploadResult.word_count || 0)
        setPipelineStartMs(Date.now())
        setStreamPhase('preprocessing')

        let finalEvent = null
        let detectedStyle = null

        await streamVerification({
          sessionId: uploadResult.session_id,
          modelProvider,
          onEvent: (evt) => {
            if (cancelledRef.current) return
            if (evt.step === 'error') throw new Error(evt.message || 'Verification failed')

            if (evt.step === 'preprocess') {
              setStreamPhase('citations_parsed')
            }

            // ── Individual citation from parse ──────────────────────────
            // Staggered: each citation appears CITATION_ITEM_DELAY ms after
            // the previous one, even if all events arrive in the same burst.
            if (evt.step === 'citation_item') {
              if (evt.detected_style) detectedStyle = evt.detected_style
              const norm = normalizeCitation(evt.citation)
              scheduleItem(() => {
                setPartialCitations(prev => {
                  if (!prev) return [norm]
                  if (prev.some(c => c.id === norm.id)) return prev // citation_update arrived first
                  return [...prev, norm]
                })
                setPendingCitationIds(prev => new Set([...prev, norm.id]))
              }, CITATION_ITEM_DELAY)
            }

            // ── Batch citations_parsed (phase transition + cache fallback) ──
            // Delayed until the item queue drains so phase advances only
            // after all individual citations have appeared.
            if (evt.step === 'citations_parsed') {
              if (evt.detected_style) detectedStyle = evt.detected_style
              scheduleAfterItems(() => {
                setPartialCitations(prev => prev ?? (evt.citations || []).map(normalizeCitation))
                setStreamPhase('citations_verified')
              })
            }

            // ── Individual citation DB-lookup result (immediate) ────────
            // Applied right away — updates the dot/badge for each reference
            // as database lookups return, regardless of display queue state.
            if (evt.step === 'citation_update') {
              const norm = normalizeCitation(evt.citation)
              setPartialCitations(prev => {
                if (!prev) return [norm]
                const idx = prev.findIndex(c => c.id === norm.id)
                if (idx === -1) return [...prev, norm]
                const next = [...prev]
                next[idx] = norm
                return next
              })
              setPendingCitationIds(prev => {
                const next = new Set(prev)
                next.delete(norm.id)
                return next
              })
            }

            if (evt.step === 'citations_verified') {
              setVerifiedCitations((evt.citations || []).map(normalizeCitation))
              setPendingCitationIds(new Set())
              setStreamPhase('claims_ready')
            }

            // ── Individual claim assessment result ──────────────────────
            // Staggered like citations: one per CLAIM_ITEM_DELAY interval.
            if (evt.step === 'claim_item') {
              const norm = normalizeClaim(evt.claim)
              scheduleItem(() => {
                setPartialClaims(prev => [...(prev ?? []), norm])
              }, CLAIM_ITEM_DELAY)
            }

            // ── Batch claims_ready (phase transition + warnings) ─────────
            // All individual claim_item events have already been emitted by
            // the backend.  flag_claims runs after streaming and may update
            // warning levels, so we merge the final versions into the existing
            // partial list rather than replacing or ignoring it.
            if (evt.step === 'claims_ready') {
              scheduleAfterItems(() => {
                const finalClaims = (evt.claims || []).map(normalizeClaim)
                setPartialClaims(prev => {
                  if (!prev || prev.length === 0) {
                    // Fallback: no claim_items arrived (cache hit / old backend)
                    return finalClaims
                  }
                  // Update each streamed claim with its post-flag_claims version
                  const byId = new Map(finalClaims.map(c => [c.id, c]))
                  return prev.map(c => byId.get(c.id) ?? c)
                })
                setPartialWarnings(evt.warnings || [])
                setStreamPhase('complete')
              })
            }

            if (evt.step === 'complete') {
              finalEvent = evt
            }
          },
        })

        if (cancelledRef.current) return
        clearTimeout(longWaitTimer)
        if (!finalEvent) throw new Error('Stream ended without a complete event.')

        // Fire the post-stream fetches in parallel with the stagger-timer drain
        // so we're not paying for them sequentially after animations finish.
        const timerDrainMs = Math.max(0, nextItemFireAt.current - Date.now()) + AFTER_ITEMS_BUFFER
        const [, health, cacheStats, reportData] = await Promise.all([
          timerDrainMs > 0 ? new Promise(r => setTimeout(r, timerDrainMs)) : Promise.resolve(),
          checkHealth().catch(() => null),
          fetchCacheStats().catch(() => null),
          fetchReport(uploadResult.session_id).catch(() => null),
        ])
        if (cancelledRef.current) return
        const sourceText = text?.trim() ? text : stripHtml(finalEvent.annotated_text || '')

        const analysis = normalizeAnalysis({
          sessionId: uploadResult.session_id,
          documentName: docName,
          sourceText,
          verifyData: {
            session_id: uploadResult.session_id,
            claims: finalEvent.claims,
            citations: finalEvent.citations,
            warnings: finalEvent.warnings,
            annotated_text: finalEvent.annotated_text,
            detected_style: finalEvent.detected_style ?? detectedStyle,
          },
          reportData,
          uploadMeta: {
            wordCount: uploadResult.word_count,
            message: uploadResult.message,
            citationStyle: citationStyle || 'auto',
          },
          health,
          cacheStats,
        })

        onComplete?.({
          sessionId: uploadResult.session_id,
          documentName: docName,
          textPreview: sourceText.slice(0, 280),
          analysis,
        })
      } catch (err) {
        clearTimeout(longWaitTimer)
        if (cancelledRef.current) return
        setPhase('error')
        onError?.(err)
      }
    },
    [onComplete, onError],
  )

  const retry = useCallback((payload) => { run(payload) }, [run])

  const phaseOrder = STREAM_PHASES.map((p) => p.id)
  const currentPhaseIdx = streamPhase ? phaseOrder.indexOf(streamPhase) : -1
  const progressPercent = streamPhase === 'complete'
    ? 100
    : Math.max(5, Math.round(((currentPhaseIdx + 1) / phaseOrder.length) * 100))

  return {
    phase,
    streamPhase,
    documentName,
    textPreview,
    sourceText,
    showLongWaitMessage,
    partialCitations,
    verifiedCitations,
    partialClaims,
    partialWarnings,
    pendingCitationIds,
    progressPercent,
    wordCount,
    pipelineStartMs,
    run,
    retry,
    reset,
  }
}
