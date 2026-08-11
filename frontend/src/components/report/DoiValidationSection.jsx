import StatusBadge from '../ui/StatusBadge'
import shared from './reportShared.module.css'
import styles from './DoiValidationSection.module.css'

const STATUS_META = {
  resolved: { label: 'DOI resolves', variant: 'ok' },
  resolvable: { label: 'DOI available', variant: 'info' },
  missing: { label: 'DOI missing', variant: 'check' },
  not_found: { label: 'No DOI found', variant: 'check' },
  invalid: { label: 'DOI invalid', variant: 'error' },
}

/** ALMOND-16 — Validate DOI resolution */
export default function DoiValidationSection({
  doiValidations,
  selectedReferenceId,
  onSelectReference,
  compact = false,
  embedded = false,
}) {
  const list = (
    <div className={styles.list}>
        {doiValidations.map((item) => {
          const meta = STATUS_META[item.status] || STATUS_META.missing
          const isSelected = selectedReferenceId === item.referenceId
          return (
            <article
              key={item.referenceId}
              className={`${styles.card} ${isSelected ? styles.cardSelected : ''} ${onSelectReference ? styles.cardClickable : ''}`}
              onClick={() => onSelectReference?.(item.referenceId)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSelectReference?.(item.referenceId)
              }}
              role={onSelectReference ? 'button' : undefined}
              tabIndex={onSelectReference ? 0 : undefined}
            >
              <div className={styles.cardTop}>
                <div>
                  <h4 className={styles.label}>{item.label}</h4>
                  <StatusBadge variant={meta.variant}>{meta.label}</StatusBadge>
                </div>
                {item.resolves === true && (
                  <span className={styles.resolvesYes}>Resolves ✓</span>
                )}
                {item.resolves === false && (
                  <span className={styles.resolvesNo}>Does not resolve</span>
                )}
              </div>

              <div className={styles.fields}>
                <div className={styles.fieldRow}>
                  <span className={styles.fieldLabel}>Your DOI</span>
                  <span className={styles.fieldValue}>
                    {item.yourDoi || <em className={styles.empty}>Not provided</em>}
                  </span>
                </div>
                <div className={styles.fieldRow}>
                  <span className={styles.fieldLabel}>Suggested DOI</span>
                  <span className={`${styles.fieldValue} ${shared.mono}`}>
                    {item.suggestedDoi || '—'}
                  </span>
                </div>
              </div>

              <p className={styles.message}>{item.message}</p>

              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.doiLink}
                  onClick={(e) => e.stopPropagation()}
                >
                  Open DOI in new tab ↗
                </a>
              )}
            </article>
          )
        })}
    </div>
  )

  if (embedded) return list

  return (
    <section className={shared.section} aria-labelledby="doi-heading">
      <div className={shared.header}>
        <div className={shared.titleRow}>
          <h3 id="doi-heading" className={shared.title}>
            DOI Validation
          </h3>
        </div>
        {!compact && (
          <p className={shared.description}>
            Digital Object Identifiers are checked for presence, format, and whether they resolve to a
            live publication record. Only DOI links open in a new browser tab.
          </p>
        )}
        {compact && (
          <p className={shared.description}>
            Check whether DOIs in your reference list resolve correctly.
          </p>
        )}
      </div>
      {list}
    </section>
  )
}
