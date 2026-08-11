import StatusBadge from '../ui/StatusBadge'
import shared from './reportShared.module.css'
import styles from './MetadataCheckSection.module.css'

function StatusIcon({ status }) {
  if (status === 'match') return <span className={styles.iconMatch}>✓</span>
  if (status === 'missing') return <span className={styles.iconMissing}>✕</span>
  return <span className={styles.iconUncertain}>!</span>
}

function SourceBadge({ check }) {
  if (check.notFound) {
    return <StatusBadge variant="check">No record in any database</StatusBadge>
  }
  if (check.usedFallback) {
    return <StatusBadge variant="ok">Found via Semantic Scholar (fallback)</StatusBadge>
  }
  return <StatusBadge variant="ok">Found via Crossref</StatusBadge>
}

/** ALMOND-15 — Check references against scholarly database */
export default function MetadataCheckSection({
  metadataChecks,
  onSelectReference,
  selectedReferenceId,
  compact = false,
  embedded = false,
}) {
  const grid = (
    <div className={styles.grid}>
        {metadataChecks.map((check) => {
          const isSelected = selectedReferenceId === check.referenceId
          return (
          <article
            key={check.referenceId}
            className={`${styles.card} ${isSelected ? styles.cardSelected : ''}`}
          >
            <div className={styles.cardHeader}>
              <div>
                <h4 className={styles.cardTitle}>{check.label}</h4>
                <SourceBadge check={check} />
              </div>
              <button
                type="button"
                className={shared.linkBtn}
                onClick={() => onSelectReference?.(check.referenceId)}
              >
                Full comparison →
              </button>
            </div>

            {check.usedFallback && !check.notFound && (
              <p className={styles.fallbackNote}>
                Primary lookup (Crossref) returned no match; result shown is from a secondary source
                and may be less reliable.
              </p>
            )}

            {check.notFound ? (
              <div className={styles.notFound}>
                <p>
                  No metadata record could be found for this reference in Crossref or Semantic Scholar.
                  Manual verification is required.
                </p>
              </div>
            ) : (
              <div className={styles.compareTable}>
                <div className={styles.compareHead}>
                  <span>Field</span>
                  <span>Your reference</span>
                  <span>Retrieved</span>
                </div>
                {(compact ? check.rows.slice(0, 3) : check.rows).map((row) => (
                  <div key={row.field} className={styles.compareRow}>
                    <span className={styles.field}>{row.field}</span>
                    <span>{row.yours}</span>
                    <span className={styles.retrieved}>
                      <StatusIcon status={row.status} />
                      {row.retrieved}
                    </span>
                  </div>
                ))}
                {compact && check.rows.length > 3 && (
                  <button
                    type="button"
                    className={shared.linkBtn}
                    onClick={() => onSelectReference?.(check.referenceId)}
                  >
                    View all {check.rows.length} fields →
                  </button>
                )}
              </div>
            )}
          </article>
          )
        })}
    </div>
  )

  if (embedded) return grid

  return (
    <section className={shared.section} aria-labelledby="metadata-heading">
      <div className={shared.header}>
        <div className={shared.titleRow}>
          <h3 id="metadata-heading" className={shared.title}>
            Scholarly Database Checks
          </h3>
        </div>
        {!compact && (
          <p className={shared.description}>
            Each reference is looked up against Crossref and, when needed, Semantic Scholar. Your
            bibliographic details are compared field-by-field with retrieved metadata.
          </p>
        )}
        {compact && (
          <p className={shared.description}>
            Compare each reference against external academic metadata sources.
          </p>
        )}
      </div>
      {grid}
    </section>
  )
}
