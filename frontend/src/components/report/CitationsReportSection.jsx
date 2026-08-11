import StatusBadge from '../ui/StatusBadge'
import { getWarningMeta } from '../../constants/warningLevels'
import shared from './reportShared.module.css'
import styles from './CitationsReportSection.module.css'

function DatabaseStatus({ citation }) {
  if (citation.sourceUsed === 'crossref' || citation.exists_in_crossref) {
    return <StatusBadge variant="ok">Found in Crossref</StatusBadge>
  }
  if (citation.sourceUsed === 'semantic_scholar' || citation.exists_in_semantic_scholar) {
    return (
      <StatusBadge variant="ok">
        {citation.usedFallback ? 'Found via Semantic Scholar (fallback)' : 'Found in Semantic Scholar'}
      </StatusBadge>
    )
  }
  if (
    citation.sourceUsed === 'not_found' ||
    (citation.exists_in_crossref === false && citation.exists_in_semantic_scholar === false)
  ) {
    return <StatusBadge variant="error">Not found in databases</StatusBadge>
  }
  return <StatusBadge variant="muted">Database check pending</StatusBadge>
}

function DoiStatus({ citation }) {
  if (citation.doi) {
    return (
      <a
        href={citation.url || `https://doi.org/${citation.doi}`}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.doiLink}
        onClick={(e) => e.stopPropagation()}
      >
        {citation.doi}
      </a>
    )
  }
  return <span className={styles.noDoi}>No DOI detected</span>
}

export default function CitationsReportSection({
  citations,
  selectedCitationId,
  onSelectCitation,
  embedded = false,
}) {
  const list = (
    <div className={styles.list}>
      {citations.length === 0 ? (
        <p className={shared.empty}>No citations match this severity filter.</p>
      ) : (
        citations.map((citation) => {
          const meta = getWarningMeta(citation.warning_level)
          const isSelected = selectedCitationId === citation.id
          return (
            <article
              key={citation.id}
              className={`${styles.card} ${isSelected ? styles.cardSelected : ''}`}
              onClick={() => onSelectCitation?.(citation.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSelectCitation?.(citation.id)
              }}
              role="button"
              tabIndex={0}
            >
              <div className={styles.cardTop}>
                <h4 className={styles.raw}>{citation.raw_text}</h4>
                <StatusBadge variant={meta.badge}>{meta.label}</StatusBadge>
              </div>

              {citation.title && <p className={styles.title}>{citation.title}</p>}

              <div className={styles.fields}>
                <div className={styles.fieldRow}>
                  <span className={styles.fieldLabel}>Authors</span>
                  <span>{citation.authors?.join('; ') || '—'}</span>
                </div>
                <div className={styles.fieldRow}>
                  <span className={styles.fieldLabel}>Year</span>
                  <span className={shared.mono}>{citation.year ?? '—'}</span>
                </div>
                <div className={styles.fieldRow}>
                  <span className={styles.fieldLabel}>DOI</span>
                  <DoiStatus citation={citation} />
                </div>
                <div className={styles.fieldRow}>
                  <span className={styles.fieldLabel}>Database</span>
                  <DatabaseStatus citation={citation} />
                </div>
              </div>

              {citation.warning_messages?.length > 0 && (
                <ul className={styles.messages}>
                  {citation.warning_messages.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              )}
            </article>
          )
        })
      )}
    </div>
  )

  if (embedded) return list

  return (
    <section className={shared.section} aria-labelledby="citations-report-heading">
      <div className={shared.header}>
        <h3 id="citations-report-heading" className={shared.title}>
          Citations
        </h3>
        <p className={shared.description}>
          Parsed citations with Crossref / Semantic Scholar lookup and DOI resolution.
        </p>
      </div>
      {list}
    </section>
  )
}
