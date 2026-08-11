import { useState } from 'react'
import StatusBadge from '../ui/StatusBadge'
import { getWarningCopy } from '../../constants/warningCopy'
import { getWarningMeta } from '../../constants/warningLevels'
import shared from './reportShared.module.css'
import styles from './WarningsSection.module.css'

/**
 * Phase 1: shows What / Why / How shell from warningCopy when available.
 * Phase 2: polish expand UX and severity sorting.
 */
export default function WarningsSection({
  warnings,
  selectedWarningIndex,
  onSelectWarning,
  embedded = false,
}) {
  const [expandedIndex, setExpandedIndex] = useState(null)

  const list = (
    <div className={styles.list}>
      {warnings.length === 0 ? (
        <p className={shared.empty}>No warnings match this severity filter.</p>
      ) : (
        warnings.map((warning, index) => {
          const meta = getWarningMeta(warning.level)
          const isSelected = selectedWarningIndex === index
          const copy = getWarningCopy(warning.type)
          const isExpanded = expandedIndex === index
          return (
            <article
              key={`${warning.type}-${index}`}
              className={`${styles.card} ${isSelected ? styles.cardSelected : ''}`}
              onClick={() => onSelectWarning?.(index)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSelectWarning?.(index)
              }}
              role={onSelectWarning ? 'button' : undefined}
              tabIndex={onSelectWarning ? 0 : undefined}
            >
              <div className={styles.cardTop}>
                <span className={styles.type}>{warning.type.replace(/_/g, ' ')}</span>
                <StatusBadge variant={meta.badge}>{meta.label}</StatusBadge>
              </div>
              <p className={styles.message}>{warning.message}</p>
              {warning.location && (
                <p className={styles.location}>{warning.location}</p>
              )}

              <button
                type="button"
                className={styles.expandBtn}
                onClick={(e) => {
                  e.stopPropagation()
                  setExpandedIndex(isExpanded ? null : index)
                }}
                aria-expanded={isExpanded}
              >
                {isExpanded ? 'Hide checking steps' : 'Show checking steps'}
              </button>

              {isExpanded && (
                <div className={styles.explain}>
                  <p>
                    <strong>What:</strong> {warning.what ?? copy.what}
                  </p>
                  <p>
                    <strong>Why:</strong> {warning.why ?? copy.why}
                  </p>
                  <div>
                    <strong>How to fix:</strong>
                    <ol className={styles.steps}>
                      {(warning.fix_steps ?? copy.fixSteps).map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </article>
          )
        })
      )}
    </div>
  )

  if (embedded) return list

  return (
    <section className={shared.section} aria-labelledby="warnings-heading">
      <div className={shared.header}>
        <h3 id="warnings-heading" className={shared.title}>
          Warnings
        </h3>
        <p className={shared.description}>
          All flagged issues from claim extraction, citation parsing, and external database checks.
        </p>
      </div>
      {list}
    </section>
  )
}
