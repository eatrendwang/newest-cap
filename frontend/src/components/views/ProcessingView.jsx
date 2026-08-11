import { useEffect, useRef } from 'react'
import { STREAM_PHASES } from '../../hooks/useVerificationFlow'
import styles from './ProcessingView.module.css'

/* ─── tiny icons ─── */
function CheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
      <path d="M1.5 5.5l3 3 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}
function SpinIcon() {
  return (
    <svg className={styles.spin} width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
      <circle cx="6.5" cy="6.5" r="5" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.2"/>
      <path d="M6.5 1.5A5 5 0 0 1 11.5 6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )
}
function WarnIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 1L13 12H1L7 1Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
      <path d="M7 5.5v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      <circle cx="7" cy="10" r="0.6" fill="currentColor"/>
    </svg>
  )
}

function WarningLevelDot({ level }) {
  const cls = level === 'possible_issue' ? styles.dotRed
    : level === 'needs_checking' ? styles.dotAmber
    : styles.dotGreen
  return <span className={`${styles.dot} ${cls}`} aria-hidden="true"/>
}

/* ─── phase timeline ─── */
function PhaseTimeline({ streamPhase }) {
  const current = STREAM_PHASES.findIndex((p) => p.id === streamPhase)
  return (
    <div className={styles.timeline}>
      {STREAM_PHASES.map((p, i) => {
        const done   = i < current
        const active = i === current
        return (
          <div key={p.id} className={`${styles.tlItem} ${done ? styles.tlDone : ''} ${active ? styles.tlActive : ''}`}>
            <div className={styles.tlDot}>
              {done ? <CheckIcon/> : active ? <SpinIcon/> : null}
            </div>
            <span className={styles.tlLabel}>{p.label}</span>
          </div>
        )
      })}
    </div>
  )
}

/* ─── section wrapper with slide-in animation ─── */
function StreamSection({ visible, children }) {
  if (!visible) return null
  return <div className={styles.section}>{children}</div>
}

/* ─── citation row ─── */
function CitationRow({ citation, verified }) {
  const level = citation.warning_level || 'ok'
  return (
    <div className={`${styles.citRow} ${verified ? styles.citRowVerified : ''}`}>
      <WarningLevelDot level={level}/>
      <div className={styles.citMain}>
        <p className={styles.citTitle}>{citation.title || citation.raw_text}</p>
        {citation.authors?.length > 0 && (
          <p className={styles.citMeta}>
            {citation.authors.slice(0, 2).join(', ')}{citation.authors.length > 2 ? ' et al.' : ''}
            {citation.year ? ` · ${citation.year}` : ''}
          </p>
        )}
      </div>
      {verified && (
        <span className={`${styles.badge} ${
          level === 'possible_issue' ? styles.badgeRed
          : level === 'needs_checking' ? styles.badgeAmber
          : styles.badgeGreen
        }`}>
          {level === 'ok' ? 'Verified' : level === 'needs_checking' ? 'Check' : 'Issue'}
        </span>
      )}
    </div>
  )
}

/* ─── claim row ─── */
function ClaimRow({ claim }) {
  const level = claim.warning_level || 'ok'
  return (
    <div className={styles.claimRow}>
      <WarningLevelDot level={level}/>
      <p className={styles.claimText}>{claim.text || claim.sentence}</p>
      {claim.has_citation && (
        <span className={styles.claimCite}>cited</span>
      )}
    </div>
  )
}

/* ─── warning row ─── */
function WarningRow({ warning }) {
  const level = warning.level || 'needs_checking'
  return (
    <div className={`${styles.warnRow} ${level === 'possible_issue' ? styles.warnRowRed : styles.warnRowAmber}`}>
      <WarnIcon/>
      <p className={styles.warnMsg}>{warning.message}</p>
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════ */
export default function ProcessingView({
  documentName,
  streamPhase,
  partialCitations,
  verifiedCitations,
  partialClaims,
  partialWarnings,
  progressPercent = 0,
  showLongWaitMessage,
  isError,
  onRetry,
  onCancel,
}) {
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [partialCitations, verifiedCitations, partialClaims])

  if (isError) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.errorCard}>
            <div className={styles.errorIcon}>✕</div>
            <p className={styles.errorTitle}>Verification could not complete</p>
            <p className={styles.errorBody}>This may be caused by a very long document or a temporary network issue.</p>
            <div className={styles.errorActions}>
              <button type="button" className={styles.primaryBtn} onClick={onRetry}>Try again</button>
              <button type="button" className={styles.textBtn} onClick={onCancel}>← Cancel and return to input</button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const displayProgress = Math.min(Math.max(0, progressPercent), 100)
  const citationsToShow = verifiedCitations ?? partialCitations
  const isVerified = Boolean(verifiedCitations)

  return (
    <div className={styles.page}>
      <div className={styles.container}>

        {/* sticky progress bar */}
        <div className={styles.stickyBar}>
          <div className={styles.stickyLeft}>
            <div className={styles.pulseRing} aria-hidden="true"/>
            <span className={styles.stickyTitle}>
              {streamPhase === 'complete' ? 'Analysis complete' : 'Analysing document…'}
            </span>
            {documentName && <span className={styles.stickyDoc}>{documentName}</span>}
          </div>
          <div className={styles.stickyRight}>
            <div className={styles.miniBar}>
              <div className={styles.miniFill} style={{ width: `${displayProgress}%` }}/>
            </div>
            <span className={styles.miniPct}>{displayProgress}%</span>
            <button type="button" className={styles.cancelBtn} onClick={onCancel}>Cancel</button>
          </div>
        </div>

        {/* phase timeline */}
        <PhaseTimeline streamPhase={streamPhase}/>

        {showLongWaitMessage && (
          <p className={styles.waitMsg}>Checking references… this may take a moment for longer documents.</p>
        )}

        {/* streaming result sections */}
        <StreamSection visible={Boolean(citationsToShow)}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>
              Citations · {citationsToShow?.length ?? 0}
            </h3>
            {isVerified
              ? <span className={`${styles.sectionBadge} ${styles.badgeGreen}`}>Verified</span>
              : <span className={`${styles.sectionBadge} ${styles.badgeAmber}`}>Parsing…</span>
            }
          </div>
          <div className={styles.list}>
            {(citationsToShow || []).map((c) => (
              <CitationRow key={c.id} citation={c} verified={isVerified}/>
            ))}
          </div>
        </StreamSection>

        <StreamSection visible={Boolean(partialClaims)}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>
              Claims · {partialClaims?.length ?? 0}
            </h3>
            <span className={`${styles.sectionBadge} ${styles.badgeGreen}`}>Analysed</span>
          </div>
          <div className={styles.list}>
            {(partialClaims || []).slice(0, 12).map((c) => (
              <ClaimRow key={c.id} claim={c}/>
            ))}
            {(partialClaims?.length ?? 0) > 12 && (
              <p className={styles.more}>+{partialClaims.length - 12} more claims in the full report</p>
            )}
          </div>
        </StreamSection>

        <StreamSection visible={Boolean(partialWarnings?.length)}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>
              Warnings · {partialWarnings?.length ?? 0}
            </h3>
          </div>
          <div className={styles.list}>
            {(partialWarnings || []).slice(0, 6).map((w, i) => (
              <WarningRow key={i} warning={w}/>
            ))}
            {(partialWarnings?.length ?? 0) > 6 && (
              <p className={styles.more}>+{partialWarnings.length - 6} more warnings in the full report</p>
            )}
          </div>
        </StreamSection>

        {streamPhase === 'complete' && (
          <div className={styles.completeNote}>
            <SpinIcon/> Building full report…
          </div>
        )}

        <div ref={bottomRef}/>
      </div>
    </div>
  )
}
