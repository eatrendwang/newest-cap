import { useEffect } from 'react'
import StatusBadge from '../ui/StatusBadge'
import { getWarningMeta } from '../../constants/warningLevels'
import styles from './VerificationDetailDrawer.module.css'

function DatabaseLines({ citation }) {
  return (
    <ul className={styles.list}>
      <li>Crossref: {citation.exists_in_crossref ? 'Found' : citation.exists_in_crossref === false ? 'Not found' : '—'}</li>
      <li>Semantic Scholar: {citation.exists_in_semantic_scholar ? 'Found' : citation.exists_in_semantic_scholar === false ? 'Not found' : '—'}</li>
    </ul>
  )
}

export default function VerificationDetailDrawer({ claim, citation, citations = [], onClose }) {
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  if (!claim && !citation) return null

  const title = claim
    ? (claim.text.length > 48 ? `Claim: ${claim.text.slice(0, 48)}…` : `Claim: ${claim.text}`)
    : citation.raw_text
  const level = claim?.warning_level || citation?.warning_level
  const meta = getWarningMeta(level)

  return (
    <>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <aside className={styles.drawer} role="dialog" aria-modal="true" aria-label="Verification details">
        <header className={styles.header}>
          <h2 className={styles.title}>{title}</h2>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className={styles.body}>
          <div className={styles.badgeRow}>
            <StatusBadge variant={meta.badge}>{meta.label}</StatusBadge>
          </div>

          {claim && (
            <>
              <div>
                <h3 className={styles.sectionTitle}>Claim text</h3>
                <p className={styles.block}>&ldquo;{claim.text}&rdquo;</p>
              </div>
              <div>
                <h3 className={styles.sectionTitle}>Sentence context</h3>
                <p className={styles.block}>{claim.sentence}</p>
              </div>
              <div>
                <h3 className={styles.sectionTitle}>Citation link</h3>
                <p className={styles.block}>
                  {claim.citation_ref
                    ? (() => {
                        const linked = citations.find((c) => c.id === claim.citation_ref)
                        return linked
                          ? `Linked to: ${linked.raw_text}`
                          : `Linked to citation ${claim.citation_ref}`
                      })()
                    : 'No citation linked to this claim.'}
                </p>
              </div>
              {claim.warning_message && (
                <div>
                  <h3 className={styles.sectionTitle}>Warning</h3>
                  <p className={styles.block}>{claim.warning_message}</p>
                </div>
              )}
            </>
          )}

          {citation && (
            <>
              <div>
                <h3 className={styles.sectionTitle}>Citation</h3>
                <p className={styles.block}>{citation.raw_text}</p>
              </div>
              {citation.title && (
                <div>
                  <h3 className={styles.sectionTitle}>Title</h3>
                  <p className={styles.block}>{citation.title}</p>
                </div>
              )}
              <div>
                <h3 className={styles.sectionTitle}>Bibliographic details</h3>
                <p className={styles.block}>
                  Authors: {citation.authors?.join('; ') || '—'}
                  <br />
                  Year: {citation.year ?? '—'}
                </p>
              </div>
              <div>
                <h3 className={styles.sectionTitle}>DOI</h3>
                {citation.doi ? (
                  <a
                    href={citation.url || `https://doi.org/${citation.doi}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.doiLink}
                  >
                    {citation.doi} ↗
                  </a>
                ) : (
                  <p className={styles.block}>No DOI detected in this citation.</p>
                )}
              </div>
              <div>
                <h3 className={styles.sectionTitle}>Database lookup</h3>
                <DatabaseLines citation={citation} />
              </div>
              {citation.warning_messages?.length > 0 && (
                <div>
                  <h3 className={styles.sectionTitle}>Warnings</h3>
                  <ul className={styles.list}>
                    {citation.warning_messages.map((msg) => (
                      <li key={msg}>{msg}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  )
}
