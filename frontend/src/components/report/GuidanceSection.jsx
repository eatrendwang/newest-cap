import StatusBadge from '../ui/StatusBadge'
import shared from './reportShared.module.css'
import styles from './GuidanceSection.module.css'

export default function GuidanceSection({ guidance, compact = false, embedded = false }) {
  const content = compact ? (
    <div className={styles.cardList}>
      {guidance.length === 0 ? (
        <p className={shared.empty}>No verification steps available.</p>
      ) : (
        guidance.map((step, index) => (
          <article key={step} className={styles.card}>
            <div className={styles.cardTop}>
              <span className={styles.stepNumber}>Step {index + 1}</span>
            </div>
            <p className={styles.cardText}>{step}</p>
          </article>
        ))
      )}
    </div>
  ) : (
    <ol className={styles.list}>
      {guidance.map((step) => (
        <li key={step} className={styles.item}>
          {step}
        </li>
      ))}
    </ol>
  )

  if (embedded) return content

  return (
    <section className={styles.section} aria-labelledby="guidance-heading">
      <div className={shared.header}>
        <div className={shared.titleRow}>
          <h3 id="guidance-heading" className={shared.title}>
            Manual Verification Steps
          </h3>
          <StatusBadge variant="info">{guidance.length} steps</StatusBadge>
        </div>
        {!compact && (
          <p className={shared.description}>
            Follow these steps to manually confirm sources flagged by the automated analysis.
          </p>
        )}
        {compact && (
          <p className={shared.description}>
            How to manually confirm flagged sources and citations.
          </p>
        )}
      </div>
      {content}
    </section>
  )
}
