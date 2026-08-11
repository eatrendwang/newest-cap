import { useEffect } from 'react'
import StatusBadge from '../ui/StatusBadge'
import MetadataComparisonTable from './MetadataComparisonTable'
import styles from './CitationDetailDrawer.module.css'

function StatusIcon({ status }) {
  if (status === 'match') return '✓'
  if (status === 'missing') return '✕'
  return '!'
}

/** Combined detail drawer for ALMOND-12 / 15 / 16 */
export default function CitationDetailDrawer({
  reference,
  metadataCheck,
  doiValidation,
  comparisonRows = null,
  onClose,
}) {
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  if (!reference) return null

  return (
    <>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <aside className={styles.drawer} role="dialog" aria-modal="true" aria-label="Reference details">
        <header className={styles.header}>
          <h2 className={styles.title}>{reference.label}</h2>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className={styles.body}>
          {(reference.warningLevel === 'possible_issue' || reference.warningLevel === 'needs_checking') && (
            <div className={styles.claimNote}>
              <strong>
                {reference.warningLevel === 'needs_checking' ? 'Why “Needs checking”?' : 'Why “Possible issue”?'}
              </strong>
              {reference.warningMessages?.length > 0 ? (
                <ul style={{ margin: '6px 0 0', paddingLeft: '1.2em', lineHeight: 1.55 }}>
                  {reference.warningMessages.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              ) : (
                <span> This reference could not be fully verified — please review manually.</span>
              )}
            </div>
          )}

          <div>
            <h3 className={styles.sectionTitle}>Reference entry</h3>
            <blockquote className={styles.rawBlock}>{reference.raw}</blockquote>
            {reference.parseWarning && (
              <div className={styles.badgeRow}>
                <StatusBadge variant="check">{reference.parseWarning}</StatusBadge>
              </div>
            )}
          </div>

          {metadataCheck && (
            <div>
              <h3 className={styles.sectionTitle}>Database check</h3>
              <div className={styles.badgeRow}>
                {metadataCheck.notFound ? (
                  <StatusBadge variant="check">No record in any database</StatusBadge>
                ) : metadataCheck.usedFallback ? (
                  <StatusBadge variant="ok">Found via Semantic Scholar (fallback)</StatusBadge>
                ) : (
                  <StatusBadge variant="ok">Found via Crossref</StatusBadge>
                )}
                {!metadataCheck.notFound && (() => {
                  const allMatch = metadataCheck.rows.every((r) => r.status === 'match')
                  const anyMismatch = metadataCheck.rows.some((r) => r.status === 'mismatch')
                  if (allMatch) return <StatusBadge variant="ok">Details match database record</StatusBadge>
                  if (anyMismatch) return <StatusBadge variant="check">Some details differ from database</StatusBadge>
                  return <StatusBadge variant="check">Some details could not be verified</StatusBadge>
                })()}
              </div>

              {!metadataCheck.notFound && (
                <div className={styles.compareTable}>
                  <div className={styles.compareHead}>
                    <span>Field</span>
                    <span>Your reference</span>
                    <span>Retrieved</span>
                  </div>
                  {metadataCheck.rows.map((row) => (
                    <div key={row.field} className={styles.compareRow}>
                      <span>{row.field}</span>
                      <span>{row.yours}</span>
                      <span>
                        <StatusIcon status={row.status} /> {row.retrieved}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Phase 1 shell — Sprint 2 comparison_rows when present */}
          <MetadataComparisonTable
            rows={comparisonRows}
            title="Metadata comparison (Sprint 2)"
          />

          {doiValidation && (
            <div>
              <h3 className={styles.sectionTitle}>DOI validation</h3>
              <div className={styles.doiBlock}>
                <p>
                  <strong>Your DOI:</strong>{' '}
                  {doiValidation.yourDoi || <em>Not provided</em>}
                </p>
                {doiValidation.suggestedDoi && (
                  <p>
                    <strong>Suggested:</strong>{' '}
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                      {doiValidation.suggestedDoi}
                    </span>
                  </p>
                )}
                <p style={{ margin: 0, fontSize: 13, color: 'var(--color-muted)' }}>
                  {doiValidation.message}
                </p>
                {doiValidation.url && (
                  <a
                    href={doiValidation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.doiLink}
                  >
                    Open DOI in new tab ↗
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
