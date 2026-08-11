import { useEffect, useRef } from 'react'
import StatusBadge from '../ui/StatusBadge'
import { getWarningMeta } from '../../constants/warningLevels'
import shared from './reportShared.module.css'
import styles from './ReferencesSection.module.css'

/** ALMOND-12 — Extract reference list entries */
export default function ReferencesSection({
  references,
  onSelectReference,
  selectedReferenceId,
  metadataByRefId = {},
  doiByRefId = {},
  compact = false,
  embedded = false,
}) {
  const selectedRef = useRef(null)

  useEffect(() => {
    if (selectedReferenceId && selectedRef.current) {
      selectedRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [selectedReferenceId, references])

  function DatabaseBadge({ check }) {
    if (!check) return <StatusBadge variant="muted">Database pending</StatusBadge>
    if (check.notFound) return <StatusBadge variant="error">Not in databases</StatusBadge>
    if (check.usedFallback) {
      return <StatusBadge variant="ok">Semantic Scholar (fallback)</StatusBadge>
    }
    return <StatusBadge variant="ok">Crossref match</StatusBadge>
  }

  function DoiBadge({ doi }) {
    if (!doi) return <StatusBadge variant="muted">DOI pending</StatusBadge>
    if (doi.yourDoi) return <StatusBadge variant="ok">DOI present</StatusBadge>
    if (doi.status === 'not_found') return <StatusBadge variant="check">No DOI found</StatusBadge>
    return <StatusBadge variant="check">DOI missing</StatusBadge>
  }

  function DetailsBadge({ check }) {
    if (!check || check.notFound || !check.rows?.length) return null
    const allMatch = check.rows.every((r) => r.status === 'match')
    if (allMatch) return <StatusBadge variant="ok">Details Verified</StatusBadge>
    return <StatusBadge variant="check">Details not Verified</StatusBadge>
  }

  let content
  if (references.length === 0) {
    content = (
      <div
        style={{
          textAlign: 'center',
          padding: '48px 24px',
          backgroundColor: 'rgba(15, 23, 42, 0.5)',
          borderRadius: '12px',
          border: '1px dashed #334155',
          margin: '16px 0',
        }}
      >
        <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>📚</div>
        <p style={{ margin: '0 0 6px 0', fontWeight: '600', color: '#f8fafc', fontSize: '1rem' }}>
          No Reference Entries Match
        </p>
        <p style={{ margin: 0, fontSize: '0.875rem', color: '#94a3b8', lineHeight: '1.5' }}>
          No references match the selected severity filter or were parsed from this section.
          <br />
          Try selecting &ldquo;All&rdquo; or ensuring your draft includes a standard bibliography.
        </p>
      </div>
    )
  } else if (compact) {
    content = (
      <div className={styles.cardList}>
        {references.map((ref) => {
          const isSelected = selectedReferenceId === ref.id
          const metadataCheck = metadataByRefId[ref.id]
          const doiValidation = doiByRefId[ref.id]
          const meta = getWarningMeta(ref.warningLevel || ref.warning_level)
          return (
            <article
              key={ref.id}
              ref={isSelected ? selectedRef : null}
              className={`${styles.card} ${isSelected ? styles.cardSelected : ''}`}
              onClick={() => onSelectReference?.(ref.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSelectReference?.(ref.id)
              }}
              role="button"
              tabIndex={0}
              aria-label={`Open details for ${ref.label}`}
            >
              <div className={styles.cardTop}>
                <strong className={styles.cardLabel}>{ref.label}</strong>
                <StatusBadge variant={meta.badge}>{meta.label}</StatusBadge>
              </div>
              <p className={styles.cardTitle}>{ref.title}</p>
              <p className={styles.cardMeta}>
                {ref.authors} · <span className={shared.mono}>{ref.year}</span>
              </p>
              {ref.parseWarning && <p className={styles.cardMeta}>{ref.parseWarning}</p>}
              <div className={styles.compactChecks}>
                <DatabaseBadge check={metadataCheck} />
                <DoiBadge doi={doiValidation} />
                <DetailsBadge check={metadataCheck} />
              </div>
              {(ref.warningLevel === 'possible_issue' || ref.warningLevel === 'needs_checking') &&
                ref.warningMessages?.length > 0 && (
                <p className={styles.claimNote}>{ref.warningMessages[0]}</p>
              )}
            </article>
          )
        })}
      </div>
    )
  } else {
    content = (
      <div className={shared.tableWrap}>
        <table className={shared.table}>
          <thead>
            <tr>
              <th>Entry</th>
              <th>Authors</th>
              <th>Year</th>
              <th>Severity</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {references.map((ref) => {
              const isSelected = selectedReferenceId === ref.id
              const meta = getWarningMeta(ref.warningLevel || ref.warning_level)
              return (
                <tr
                  key={ref.id}
                  className={`${shared.clickable} ${isSelected ? styles.rowSelected : ''}`}
                  onClick={() => onSelectReference?.(ref.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onSelectReference?.(ref.id)
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Open details for ${ref.label}`}
                >
                  <td>
                    <strong>{ref.label}</strong>
                    <p className={shared.sentence}>{ref.title}</p>
                    <p className={shared.sentence}>{ref.raw}</p>
                  </td>
                  <td>{ref.authors}</td>
                  <td className={shared.mono}>{ref.year}</td>
                  <td>
                    <StatusBadge variant={meta.badge}>{meta.label}</StatusBadge>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={shared.linkBtn}
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectReference?.(ref.id)
                      }}
                    >
                      Details →
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  if (embedded) return content

  return (
    <section className={shared.section} aria-labelledby="references-heading">
      <div className={shared.header}>
        <div className={shared.titleRow}>
          <h3 id="references-heading" className={shared.title}>
            Reference List Entries
          </h3>
          <StatusBadge variant="info">{references.length} found</StatusBadge>
        </div>
        {!compact && (
          <p className={shared.description}>
            Bibliography entries extracted from your document, with database and DOI checks when
            available.
          </p>
        )}
      </div>
      {content}
    </section>
  )
}