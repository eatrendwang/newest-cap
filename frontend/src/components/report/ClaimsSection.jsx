import { useEffect, useRef } from 'react'
import StatusBadge from '../ui/StatusBadge'
import { getWarningMeta } from '../../constants/warningLevels'
import shared from './reportShared.module.css'
import styles from './ClaimsSection.module.css'

const RELEVANCE_LABEL = {
  supports: 'Supports claim',
  partial: 'Partial support',
  mismatch: 'Does not match',
  cannot_determine: 'Could not determine',
}

function citationLabel(claim) {
  switch (claim.citation_source) {
    case 'inherited_backward':
      return 'Has citation in an earlier sentence'
    case 'inherited_forward':
      return 'Has citation in a later sentence'
    default:
      return 'Has citation'
  }
}

export default function ClaimsSection({
  claims,
  selectedClaimId,
  onSelectClaim,
  onViewCitation,
  embedded = false,
}) {
  const selectedRef = useRef(null)

  useEffect(() => {
    if (selectedClaimId && selectedRef.current) {
      selectedRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [selectedClaimId, claims])

  const list = (
    <div className={styles.list}>
      {claims.length === 0 ? (
        <p className={shared.empty}>No claims match this severity filter.</p>
      ) : (
        claims.map((claim, index) => {
          const meta = getWarningMeta(claim.warning_level || claim.warningLevel)
          const isSelected = selectedClaimId === claim.id
          const relevanceLabel = claim.relevance ? RELEVANCE_LABEL[claim.relevance] || claim.relevance : null
          return (
            <article
              key={claim.id}
              ref={isSelected ? selectedRef : null}
              className={`${styles.card} ${isSelected ? styles.cardSelected : ''}`}
              onClick={() => onSelectClaim?.(claim.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSelectClaim?.(claim.id)
              }}
              role="button"
              tabIndex={0}
            >
              <div className={styles.cardTop}>
                <span className={styles.index}>#{index + 1}</span>
                <StatusBadge variant={meta.badge}>{meta.label}</StatusBadge>
              </div>
              <p className={styles.claimText}>&ldquo;{claim.text || claim.content}&rdquo;</p>
              <p className={styles.sentence}>{claim.sentence}</p>

              {(claim.locationLabel || claim.claimType || relevanceLabel) && (
                <div className={styles.meta}>
                  {claim.locationLabel && (
                    <span className={styles.cited}>{claim.locationLabel}</span>
                  )}
                  {claim.claimType && (
                    <span className={styles.cited}>Type: {claim.claimType}</span>
                  )}
                  {relevanceLabel && (
                    <span className={styles.cited}>{relevanceLabel}</span>
                  )}
                </div>
              )}

              <div className={styles.meta}>
                {claim.has_citation ? (
                  <span className={styles.cited}>{citationLabel(claim)}</span>
                ) : (claim.needs_citation === false || claim.needsCitation === false) ? (
                  <span className={styles.cited}>No citation needed</span>
                ) : (
                  <span className={styles.uncited}>No citation linked</span>
                )}
                {claim.has_citation && (claim.citation_ref || claim.citationRef) && onViewCitation && (
                  <button
                    type="button"
                    className={shared.linkBtn}
                    onClick={(e) => {
                      e.stopPropagation()
                      onViewCitation(claim.citation_ref || claim.citationRef)
                    }}
                  >
                    View linked citation →
                  </button>
                )}
              </div>

              {(claim.warning || claim.warning_message) && (
                <div className={styles.tipBox}>
                  <strong className={styles.tipTitle}>Claim verification tip</strong>
                  {claim.warning || claim.warning_message}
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
    <section className={shared.section} aria-labelledby="claims-heading">
      <div className={shared.header}>
        <h3 id="claims-heading" className={shared.title}>
          Claims
        </h3>
        <p className={shared.description}>
          Factual assertions extracted from your text, linked to citations where detected.
        </p>
      </div>
      {list}
    </section>
  )
}
