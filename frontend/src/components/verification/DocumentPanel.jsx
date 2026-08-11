import { useEffect, useRef } from 'react'
import { getWarningShortCopy } from '../../constants/warningLevels'
import styles from './DocumentPanel.module.css'

const SELECTED_CLASS = 'doc-hl--selected'

function clearSelectionMarks(container) {
  container.querySelectorAll(`mark.${SELECTED_CLASS}`).forEach((el) => {
    el.classList.remove(SELECTED_CLASS)
  })
}

function scrollToTextMatch(container, text, pulseTimerRef) {
  if (!text) return false

  const elements = container.querySelectorAll('mark, span, a, p')
  let target = null

  for (const el of elements) {
    const elText = el.textContent?.trim() || ''
    if (elText === text || (text.includes(elText) && elText.length > 3)) {
      target = el
      break
    }
  }

  if (!target) return false

  target.scrollIntoView({ behavior: 'smooth', block: 'center' })
  target.classList.add(SELECTED_CLASS)
  clearTimeout(pulseTimerRef.current)
  pulseTimerRef.current = setTimeout(() => {
    target.classList.remove(SELECTED_CLASS)
  }, 1800)

  return true
}

/** Left panel — backend annotated_text HTML or plain source fallback */
export default function DocumentPanel({
  documentName,
  sourceText,
  annotatedText,
  streamPhase = null,
  selectionActive = false,
  selectedClaimId = null,
  selectedCitationId = null,
  claims = [],
  citations = [],
  onHighlightClick,
}) {
  const bodyRef = useRef(null)
  const pulseTimerRef = useRef(null)

  useEffect(() => {
    const container = bodyRef.current
    if (!container) return undefined

    clearSelectionMarks(container)

    if (!selectionActive) return undefined

    const kind = selectedClaimId ? 'claim' : selectedCitationId ? 'citation' : null
    const itemId = selectedClaimId || selectedCitationId
    if (!kind || !itemId) return undefined

    const targets = container.querySelectorAll(
      `mark.doc-hl[data-kind="${kind}"][data-id="${itemId}"]`,
    )

    if (targets.length > 0) {
      targets[0].scrollIntoView({ behavior: 'smooth', block: 'center' })
      targets.forEach((el) => el.classList.add(SELECTED_CLASS))
      return () => clearSelectionMarks(container)
    }

    if (selectedClaimId) {
      const claim = claims.find((c) => c.id === selectedClaimId)
      if (claim?.text) {
        scrollToTextMatch(container, claim.text.trim(), pulseTimerRef)
      }
    } else if (selectedCitationId) {
      const citation = citations.find((c) => c.id === selectedCitationId)
      const citeText = (citation?.text || citation?.content || citation?.raw_text || '').trim()
      if (citeText) {
        scrollToTextMatch(container, citeText, pulseTimerRef)
      }
    }

    return () => {
      clearSelectionMarks(container)
      clearTimeout(pulseTimerRef.current)
    }
  }, [selectionActive, selectedClaimId, selectedCitationId, annotatedText, claims, citations])

  // Phase 1: wire click-on-highlight → parent selection (Phase 2 polishes UX)
  useEffect(() => {
    const container = bodyRef.current
    if (!container || !onHighlightClick) return undefined

    const handleClick = (e) => {
      const mark = e.target.closest?.('mark.doc-hl')
      if (!mark || !container.contains(mark)) return
      const kind = mark.getAttribute('data-kind')
      const id = mark.getAttribute('data-id')
      if (kind && id) onHighlightClick({ kind, id })
    }

    container.addEventListener('click', handleClick)
    return () => container.removeEventListener('click', handleClick)
  }, [onHighlightClick, annotatedText])

  // Enrich highlight tooltips from claim/citation messages when title is empty
  useEffect(() => {
    const container = bodyRef.current
    if (!container) return

    container.querySelectorAll('mark.doc-hl').forEach((mark) => {
      if (mark.getAttribute('title')) return
      const kind = mark.getAttribute('data-kind')
      const id = mark.getAttribute('data-id')
      if (kind === 'claim') {
        const claim = claims.find((c) => c.id === id)
        const tip =
          claim?.warning_message ||
          claim?.warningMessage ||
          getWarningShortCopy(claim?.warning_level || claim?.warningLevel || 'ok', 'claims')
        if (tip) mark.setAttribute('title', tip)
      } else if (kind === 'citation') {
        const citation = citations.find((c) => c.id === id)
        const tip =
          citation?.warning_messages?.join('; ') ||
          citation?.title ||
          getWarningShortCopy(citation?.warning_level || citation?.warningLevel || 'ok', 'citations')
        if (tip) mark.setAttribute('title', tip)
      }
    })
  }, [annotatedText, claims, citations])

  const hasAnnotated = Boolean(annotatedText?.trim())
  const hasSource    = Boolean(sourceText?.trim())
  const isAnalyzing = !hasAnnotated && streamPhase && streamPhase !== 'complete'
  // During file upload phase, text not yet extracted from server
  const isExtractingFile = isAnalyzing && !hasSource && streamPhase === 'uploading'

  const phaseLabels = {
    uploading: 'Uploading…',
    preprocessing: 'Parsing text…',
    citations_parsed: 'Citations found — verifying…',
    citations_verified: 'References verified — analysing claims…',
    claims_ready: 'Building report…',
    complete: 'Finalizing…',
  }
  const analyzingLabel = phaseLabels[streamPhase] ?? 'Analyzing…'

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <span className={styles.docLabel}>
          <span aria-hidden="true">📄</span>
          {documentName || 'Document'}
        </span>
        {isAnalyzing ? (
          <span className={styles.docLabel} style={{ color: 'var(--color-primary)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
            <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: 'currentColor', marginRight: 5, animation: 'pulse 1.2s ease-in-out infinite' }} aria-hidden="true" />
            {analyzingLabel}
          </span>
        ) : (
          <span className={styles.docLabel}>{hasAnnotated ? 'Annotated document' : 'Source text'}</span>
        )}
      </div>

      <div className={styles.body} ref={bodyRef}>
        <div className={styles.content}>
          {hasAnnotated ? (
            <div
              className={styles.annotated}
              style={{ whiteSpace: 'pre-wrap' }}
              dangerouslySetInnerHTML={{ __html: annotatedText }}
            />
          ) : isExtractingFile ? (
            <div className={styles.loadingPlaceholder}>
              {[90, 75, 85, 60, 80, 70, 88, 65, 78, 55].map((w, i) => (
                <div
                  key={i}
                  className={styles.loadingPlaceholderLine}
                  style={{ width: `${w}%`, animationDelay: `${i * 0.07}s` }}
                />
              ))}
            </div>
          ) : (
            <pre className={styles.plainText} style={{ whiteSpace: 'pre-wrap' }}>
              {sourceText}
            </pre>
          )}
        </div>
      </div>

      {hasAnnotated && (
        <div className={styles.hintBar}>
          Click a highlight to select it in the report · Hover a level for a short description
        </div>
      )}
    </div>
  )
}
