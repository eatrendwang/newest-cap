import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'framer-motion'
import ClaimsSection from '../report/ClaimsSection'
import CitationsSection from '../report/CitationsSection'
import CitationDetailDrawer from '../report/CitationDetailDrawer'
import ExportMenu from '../report/ExportMenu'
import ReferencesSection from '../report/ReferencesSection'
import SeverityFilter from '../report/SeverityFilter'
import SeverityLegend from '../report/SeverityLegend'
import { SkeletonCards, SkeletonStatGrid, TabLoading } from '../ui/Skeleton'
import { countBySeverity, filterAndSortBySeverity } from '../../utils/severity'

import styles from './CitationAnalysisPanel.module.css'



const TABS = [
  { id: 'claims',     label: 'Claims' },
  { id: 'citations',  label: 'In-Text Citations' },
  { id: 'references', label: 'Reference List' },
]

const PHASE_LABEL = {
  uploading:           'Uploading document…',
  preprocessing:       'Parsing text…',
  citations_parsed:    'Citations found — verifying references…',
  citations_verified:  'Verifying against academic databases…',
  claims_ready:        'Analysing claims…',
  complete:            'Building final report…',
}

const PHASE_TIPS = {
  uploading:           ['Sending your document to the server…', 'Getting ready to analyse…'],
  preprocessing:       ['Extracting citation markers…', 'Identifying sentence boundaries…', 'Parsing reference patterns…'],
  citations_parsed:    ['Cross-referencing with academic databases…', 'Looking up DOIs in Crossref…', 'Searching Semantic Scholar…'],
  citations_verified:  ['Checking author names and publication years…', 'Comparing reference metadata…', 'Validating journal names…'],
  claims_ready:        ['Identifying factual claims…', 'Checking for unsupported assertions…', 'Reviewing claim–citation links…'],
  complete:            ['Compiling final report…', 'Almost there!'],
}

const PHASE_ORDER = ['uploading', 'preprocessing', 'citations_parsed', 'citations_verified', 'claims_ready', 'complete']

function StreamingProgressBar({ streamPhase, percent }) {
  const label = PHASE_LABEL[streamPhase] ?? 'Analyzing…'
  const phaseIdx = PHASE_ORDER.indexOf(streamPhase)
  const tips = PHASE_TIPS[streamPhase] ?? []
  const [tipIdx, setTipIdx] = useState(0)
  const intervalRef = useRef(null)

  const motionPct = useMotionValue(0)
  const springPct = useSpring(motionPct, { stiffness: 80, damping: 18 })
  const fillWidth  = useTransform(springPct, v => `${v}%`)
  const displayPct = useTransform(springPct, v => `${Math.round(v)}%`)

  useEffect(() => {
    motionPct.set(percent)
  }, [percent, motionPct])

  useEffect(() => {
    setTipIdx(0)
    clearInterval(intervalRef.current)
    if (tips.length > 1) {
      intervalRef.current = setInterval(() => {
        setTipIdx((i) => (i + 1) % tips.length)
      }, 3200)
    }
    return () => clearInterval(intervalRef.current)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamPhase])

  return (
    <motion.div
      className={styles.streamWrapper}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
    >
      <div className={styles.streamBar}>
        <div className={styles.streamDots}>
          {PHASE_ORDER.slice(0, 5).map((p, i) => (
            <motion.div
              key={p}
              className={styles.streamDot}
              animate={{
                background: i <= phaseIdx
                  ? 'var(--color-primary)'
                  : 'var(--color-primary-border)',
                scale: i === phaseIdx ? [1, 1.4, 1] : 1,
              }}
              transition={i === phaseIdx
                ? { scale: { repeat: Infinity, duration: 1, ease: 'easeInOut' } }
                : { duration: 0.3 }
              }
            />
          ))}
        </div>
        <motion.span
          key={label}
          className={styles.streamLabel}
          initial={{ opacity: 0, x: 6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25 }}
        >
          {label}
        </motion.span>
        <div className={styles.streamTrack}>
          <motion.div className={styles.streamFill} style={{ width: fillWidth }} />
        </div>
        <motion.span className={styles.streamPct}>{displayPct}</motion.span>
      </div>
      {tips.length > 0 && (
        <AnimatePresence mode="wait">
          <motion.p
            key={`${streamPhase}-${tipIdx}`}
            className={styles.streamTip}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.35 }}
          >
            {tips[tipIdx]}
          </motion.p>
        </AnimatePresence>
      )}
    </motion.div>
  )
}

function StreamingRefList({ refs, pendingIds }) {
  return (
    <div className={styles.streamList}>
      {refs.map((r) => {
        const isPending = pendingIds.has(r.id)
        const level = r.warning_level || 'ok'
        return (
          <motion.div
            key={r.id}
            className={styles.streamRow}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          >
            <span
              className={`${styles.refDot} ${
                isPending ? styles.refDotPending
                : level === 'possible_issue' ? styles.refDotRed
                : level === 'needs_checking'  ? styles.refDotAmber
                : styles.refDotGreen
              }`}
              aria-hidden="true"
            />
            <div className={styles.streamBody}>
              <p className={styles.streamTitle}>{r.title || r.raw_text}</p>
              {(r.authors?.length > 0 || r.year) && (
                <p className={styles.streamMeta}>
                  {(r.authors || []).slice(0, 2).join(', ')}{(r.authors?.length ?? 0) > 2 ? ' et al.' : ''}
                  {r.year ? ` · ${r.year}` : ''}
                </p>
              )}
            </div>
            {!isPending && (
              <span className={`${styles.streamBadge} ${
                level === 'possible_issue' ? styles.streamBadgeRed
                : level === 'needs_checking'  ? styles.streamBadgeAmber
                : styles.streamBadgeGreen
              }`}>
                {level === 'ok' ? 'Verified' : level === 'needs_checking' ? 'Check' : 'Issue'}
              </span>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

export default function CitationAnalysisPanel({
  analysis = null,
  flowState = null,
  selectedClaimId = null,
  selectedCitationId,
  selectedReferenceId: externalReferenceId,
  onSelectClaim,
  onSelectCitation,
  onSelectReference,
  onCancel,
  onRetry,
}) {
  const [activeTab, setActiveTab] = useState('claims')
  const [internalReferenceId, setInternalReferenceId] = useState(null)
  const [severityFilter, setSeverityFilter] = useState('all')
  const [toastMessage, setToastMessage] = useState(null)
  const bodyRef = useRef(null)
  const toolbarRef = useRef(null)

  const handleBackToTop = () => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    // Mobile layout scrolls the page (body overflow: visible) — bring toolbar into view.
    toolbarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const isStreaming = !analysis && flowState?.phase === 'running'
  const isError     = !analysis && flowState?.phase === 'error'

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (!isStreaming) return
    const t = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(t)
  }, [isStreaming])

  const estLabel = (() => {
    const wc = flowState?.wordCount ?? 0
    const startMs = flowState?.pipelineStartMs ?? 0
    const phase = flowState?.streamPhase
    if (!wc || !startMs || !isStreaming) return null
    if (phase === 'complete') return null
    const totalSec = Math.ceil(wc / 40)
    const elapsedSec = (nowMs - startMs) / 1000
    const remaining = Math.max(5, Math.round(totalSec - elapsedSec))
    if (remaining < 60) return `~${remaining}s remaining`
    const mins = Math.floor(remaining / 60)
    const secs = remaining % 60
    return secs > 0 ? `~${mins}m ${secs}s remaining` : `~${mins} min remaining`
  })()
  const streamPhase = flowState?.streamPhase ?? null

  const selectedReferenceId = externalReferenceId ?? internalReferenceId

  // Streaming partial data — available before full analysis is ready
  const streamClaims    = flowState?.partialClaims    ?? null
  const streamWarnings  = flowState?.partialWarnings  ?? null
  const streamReferences  = flowState?.verifiedCitations ?? flowState?.partialCitations ?? null
  const pendingCitationIds = flowState?.pendingCitationIds ?? new Set()

  // During streaming the backend sends raw citation objects whose raw_text fields
  // are too short/ambiguous to reliably classify as in-text vs reference entries
  // (IEEE [1],[2] markers look identical for both).  Show everything in the
  // References tab while streaming; the proper split happens in normalizeAnalysis
  // once the full source text is available.
  const streamInText = null
  const streamRefEntries = streamReferences

  // Full analysis data — only available once analysis is complete
  const metadataByRefId = useMemo(() => {
    const map = {}
    for (const check of analysis?.metadataChecks ?? []) map[check.referenceId] = check
    return map
  }, [analysis?.metadataChecks])

  const doiByRefId = useMemo(() => {
    const map = {}
    for (const item of analysis?.doiValidations ?? []) map[item.referenceId] = item
    return map
  }, [analysis?.doiValidations])

  // Claims: use analysis.claims when ready, fall back to streaming partial claims
  const allClaims = analysis?.claims ?? streamClaims ?? []
  const filteredClaims = useMemo(
    () => filterAndSortBySeverity(allClaims, severityFilter),
    [allClaims, severityFilter],
  )

  const filteredCitations = useMemo(
    () => filterAndSortBySeverity(analysis?.inTextCitations ?? [], severityFilter),
    [analysis?.inTextCitations, severityFilter],
  )

  const filteredReferences = useMemo(
    () => filterAndSortBySeverity(analysis?.referenceEntries ?? [], severityFilter),
    [analysis?.referenceEntries, severityFilter],
  )

  const severityPool = useMemo(
    () => [
      ...(analysis?.claims ?? streamClaims ?? []),
      ...(analysis?.inTextCitations ?? streamInText ?? []),
      ...(analysis?.referenceEntries ?? streamRefEntries ?? []),
    ],
    [analysis?.claims, analysis?.inTextCitations, analysis?.referenceEntries, streamClaims, streamInText, streamRefEntries],
  )

  const severityCounts = useMemo(() => countBySeverity(severityPool), [severityPool])

  const visibleCount = useMemo(() => {
    if (activeTab === 'claims') return filteredClaims.length
    if (activeTab === 'citations') return filteredCitations.length
    return filteredReferences.length
  }, [activeTab, filteredClaims.length, filteredCitations.length, filteredReferences.length])

  useEffect(() => {
    if (severityFilter === 'all' || severityFilter === 'ok') return
    const claimHits = filteredClaims.length
    const citeHits  = filteredCitations.length + filteredReferences.length
    if (claimHits > 0 && citeHits === 0 && activeTab !== 'claims') setActiveTab('claims')
  }, [severityFilter, filteredClaims.length, filteredCitations.length, filteredReferences.length, activeTab])

  const selectedReference = useMemo(
    () => analysis?.referenceEntries?.find((r) => r.id === selectedReferenceId) ?? null,
    [analysis?.referenceEntries, selectedReferenceId],
  )

  const selectedCitationForRows = useMemo(() => {
    if (!selectedReference) return null
    const citeId = selectedReference.citationIds?.[0]
    return analysis?.citations?.find((c) => c.id === citeId) ?? null
  }, [analysis?.citations, selectedReference])

  const selectedMetadata = metadataByRefId[selectedReferenceId] ?? null
  const selectedDoi      = doiByRefId[selectedReferenceId] ?? null

  const storySummary = analysis?.storySummary ?? {
    inTextCitations: analysis?.inTextCitations?.length ?? 0,
    referenceEntries: analysis?.referenceEntries?.length ?? 0,
    databaseMatches: 0,
    doiMissing: 0,
  }

  const openReference = (referenceId) => {
    setInternalReferenceId(referenceId)
    setActiveTab('references')
    onSelectReference?.(referenceId)
  }

  const viewLinkedCitation = (citationId) => {
    if (!citationId || !analysis) return
    setSeverityFilter('all')
    const isInText = (analysis.inTextCitations ?? []).some((c) => c.id === citationId)
    if (isInText) { setActiveTab('citations'); onSelectCitation?.(citationId); return }
    const ref = (analysis.referenceEntries ?? []).find(
      (r) => r.id === citationId || r.citationIds?.includes(citationId),
    )
    if (ref) { openReference(ref.id); return }
    setActiveTab('citations'); onSelectCitation?.(citationId)
  }

  const closeReference = () => { setInternalReferenceId(null); onSelectReference?.(null) }

  // Left-panel highlight (or parent selection) → switch tab and ensure item is visible
  useEffect(() => {
    if (selectedClaimId) {
      setActiveTab('claims')
      if (!filteredClaims.some((c) => c.id === selectedClaimId)) {
        setSeverityFilter('all')
      }
      return
    }
    if (selectedReferenceId) {
      setActiveTab('references')
      setInternalReferenceId(selectedReferenceId)
      if (!filteredReferences.some((r) => r.id === selectedReferenceId)) {
        setSeverityFilter('all')
      }
      return
    }
    if (selectedCitationId) {
      const isInText = (analysis?.inTextCitations ?? streamInText ?? []).some(
        (c) => c.id === selectedCitationId,
      )
      if (isInText) {
        setActiveTab('citations')
        if (!filteredCitations.some((c) => c.id === selectedCitationId)) {
          setSeverityFilter('all')
        }
        return
      }
      const ref = (analysis?.referenceEntries ?? []).find(
        (r) => r.id === selectedCitationId || r.citationIds?.includes(selectedCitationId),
      )
      if (ref) {
        setActiveTab('references')
        setInternalReferenceId(ref.id)
        if (!filteredReferences.some((r) => r.id === ref.id)) {
          setSeverityFilter('all')
        }
      }
    }
  }, [selectedClaimId, selectedCitationId, selectedReferenceId])

  const handleExportSuccess = (msg = 'Report exported successfully!') => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  const getTabCount = (tabId) => {
    if (tabId === 'claims') {
      const base = analysis?.claims?.length ?? streamClaims?.length ?? null
      return base === null ? null : severityFilter === 'all' ? base : filteredClaims.length
    }
    if (tabId === 'references') {
      const base = analysis?.referenceEntries?.length ?? streamRefEntries?.length ?? null
      return base === null ? null : severityFilter === 'all' ? base : filteredReferences.length
    }
    if (tabId === 'citations') {
      if (!analysis) return streamInText?.length ?? null
      return severityFilter === 'all' ? (analysis.inTextCitations?.length ?? 0) : filteredCitations.length
    }
    return 0
  }

  // ─── Error state ──────────────────────────────────────────────────────────
  if (isError) {
    return (
      <div className={styles.panel}>
        <div className={styles.errorState}>
          <p className={styles.errorTitle}>Verification failed</p>
          <p className={styles.errorBody}>A network error or timeout occurred.</p>
          <div className={styles.errorActions}>
            {onRetry && <button type="button" className={styles.primaryBtn} onClick={onRetry}>Try again</button>}
            {onCancel && <button type="button" className={styles.textBtn} onClick={onCancel}>← Back to input</button>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.panel}>
      {/* ── Toolbar ─────────────────────────────────────────────── */}
      <div className={styles.toolbar} ref={toolbarRef}>
        <div>
          <h2 className={styles.title}>
            {analysis ? 'Verification Report' : 'Analyzing…'}
          </h2>
          <p className={styles.subtitle}>
            {analysis?.documentName ?? flowState?.documentName ?? ''}
            {analysis?.uploadMeta?.wordCount != null && <> · {analysis.uploadMeta.wordCount.toLocaleString()} words</>}
            {analysis?.detectedStyle && <> · {analysis.detectedStyle}</>}
            {estLabel && <> · <span className={styles.estTime}>{estLabel}</span></>}
          </p>
        </div>
        {analysis && (
          <div className={styles.toolbarActions}>
            <ExportMenu analysis={analysis} onExportSuccess={handleExportSuccess} />
            <button
              type="button"
              className={styles.backToTopBtn}
              onClick={handleBackToTop}
              aria-label="Back to top of report panel"
            >
              Back to top
            </button>
          </div>
        )}
      </div>

      <div className={styles.body} ref={bodyRef}>
        {/* Streaming progress bar — shown while analysis is in-flight */}
        <AnimatePresence>
          {isStreaming && (
            <StreamingProgressBar
              streamPhase={flowState.streamPhase}
              percent={flowState.progressPercent}
            />
          )}
        </AnimatePresence>

        {/* Info note — only shown once analysis is ready */}
        <AnimatePresence>
          {analysis && (
            <motion.div
              className={styles.note}
              role="note"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            >
              <span aria-hidden="true">ℹ</span>
              <p>
                Severity counts include claims and citations. Yellow &quot;Possible issue&quot; often
                comes from claims — open the Claims tab.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {analysis?.summary && <p className={styles.summaryText}>{analysis.summary}</p>}

        {/* Stats summary grid — skeleton while streaming */}
        {analysis ? (
          <motion.div
            className={styles.summaryGrid}
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.06 } },
            }}
          >
            {[
              { value: analysis.claims?.length ?? 0, label: 'Claims' },
              { value: storySummary.inTextCitations, label: 'In-text citations' },
              { value: storySummary.referenceEntries, label: 'Reference entries' },
              { value: severityCounts.possible_issue, label: 'Possible issues', highlight: true },
            ].map((card) => (
              <motion.div
                key={card.label}
                className={`${styles.summaryCard} ${card.highlight ? styles.summaryCardHighlight : ''}`}
                variants={{
                  hidden: { opacity: 0, scale: 0.9, y: 8 },
                  visible: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 400, damping: 28 } },
                }}
              >
                <span className={styles.summaryValue}>{card.value}</span>
                <span className={styles.summaryLabel}>{card.label}</span>
              </motion.div>
            ))}
          </motion.div>
        ) : (
          <SkeletonStatGrid />
        )}

        {analysis && (
          <>
            <SeverityFilter value={severityFilter} onChange={setSeverityFilter} counts={severityCounts} totalVisible={visibleCount} totalAll={severityCounts.all} />
            <SeverityLegend scope={activeTab === 'claims' ? 'claims' : 'citations'} compact />
          </>
        )}

        {/* ── Tabs ───────────────────────────────────────────────── */}
        <nav className={styles.tabs} aria-label="Report sections">
          {TABS.map((tab) => {
            const count = getTabCount(tab.id)
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                className={`${styles.tab} ${isActive ? styles.tabActive : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
                <span className={styles.tabCount}>
                  {count === null ? '…' : count}
                </span>
                {isActive && (
                  <motion.div
                    layoutId="tab-indicator"
                    className={styles.tabIndicator}
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
              </button>
            )
          })}
        </nav>

        {/* ── Tab content ────────────────────────────────────────── */}
        <div className={styles.tabPanel}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ type: 'spring', stiffness: 400, damping: 38, mass: 0.6 }}
              style={{ height: '100%' }}
            >
              {activeTab === 'claims' && (
                allClaims.length > 0 ? (
                  <motion.div
                    key="claims-list"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ClaimsSection
                      claims={filteredClaims}
                      selectedClaimId={selectedClaimId}
                      onSelectClaim={onSelectClaim}
                      onViewCitation={analysis ? viewLinkedCitation : null}
                      embedded
                    />
                  </motion.div>
                ) : analysis ? (
                  <motion.div
                    key="claims-empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2 }}
                  >
                    <p style={{ padding: '1.5rem', color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
                      No factual claims were detected in this document.
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="claims-loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                  >
                    <TabLoading
                      label="Analysing claims…"
                      subtext={
                        isStreaming
                          ? (streamPhase === 'claims_ready' ? 'Almost done — compiling results…'
                            : streamPhase === 'citations_verified' ? 'Citations verified — extracting factual claims…'
                            : 'Waiting for citation verification to complete…')
                          : null
                      }
                      cardCount={4}
                      cardLines={3}
                    />
                  </motion.div>
                )
              )}
              {activeTab === 'citations' && (
                analysis ? (
                  <CitationsSection
                    citations={filteredCitations}
                    selectedCitationId={selectedCitationId}
                    onSelectCitation={onSelectCitation}
                    onSelectReference={openReference}
                    compact
                    embedded
                  />
                ) : streamInText?.length > 0 ? (
                  <StreamingRefList refs={streamInText} pendingIds={pendingCitationIds} />
                ) : (
                  <TabLoading
                    label="Verifying in-text citations…"
                    subtext={
                      isStreaming
                        ? (streamPhase === 'citations_parsed' ? 'Citations found — verifying against databases…'
                          : streamPhase === 'citations_verified' || streamPhase === 'claims_ready' ? 'Verification done — building full report…'
                          : 'Waiting for citations to be parsed…')
                        : null
                    }
                    cardCount={4}
                    cardLines={2}
                  />
                )
              )}
              {activeTab === 'references' && (
                analysis ? (
                  <ReferencesSection
                    references={filteredReferences}
                    selectedReferenceId={selectedReferenceId}
                    metadataByRefId={metadataByRefId}
                    doiByRefId={doiByRefId}
                    onSelectReference={openReference}
                    compact
                    embedded
                  />
                ) : streamRefEntries?.length > 0 ? (
                  <StreamingRefList refs={streamRefEntries} pendingIds={pendingCitationIds} />
                ) : (
                  <TabLoading
                    label="Building reference list…"
                    subtext={
                      isStreaming
                        ? (streamPhase === 'citations_verified' || streamPhase === 'claims_ready' ? 'Reference metadata verified — compiling entries…'
                          : 'Waiting for references to be verified…')
                        : null
                    }
                    cardCount={3}
                    cardLines={4}
                  />
                )
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {analysis && (
        <CitationDetailDrawer
          reference={selectedReference}
          metadataCheck={selectedMetadata}
          doiValidation={selectedDoi}
          comparisonRows={selectedCitationForRows?.comparisonRows ?? selectedMetadata?.rows ?? null}
          onClose={closeReference}
        />
      )}

      {toastMessage && (
        <motion.div
          className={styles.toast}
          initial={{ opacity: 0, y: 24, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.92 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        >
          <span>✅</span><span>{toastMessage}</span>
        </motion.div>
      )}
    </div>
  )
}
