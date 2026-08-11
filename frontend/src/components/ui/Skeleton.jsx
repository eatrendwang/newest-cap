import styles from './Skeleton.module.css'

export function SkeletonLine({ width = '100%' }) {
  return <div className={styles.line} style={{ width }} />
}

export function SkeletonCard({ lines = 3 }) {
  const widths = ['85%', '70%', '55%', '40%']
  return (
    <div className={styles.card}>
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonLine key={i} width={widths[i % widths.length]} />
      ))}
    </div>
  )
}

export function SkeletonCards({ n = 3, lines = 3 }) {
  return (
    <div className={styles.list}>
      {Array.from({ length: n }).map((_, i) => (
        <SkeletonCard key={i} lines={lines} />
      ))}
    </div>
  )
}

export function SkeletonStatGrid() {
  return (
    <div className={styles.statGrid}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className={styles.statCard}>
          <SkeletonLine width="40%" />
          <SkeletonLine width="60%" />
        </div>
      ))}
    </div>
  )
}

/**
 * Tab-level loading state: spinning circle + label + skeleton cards.
 * label      – short heading shown next to spinner
 * subtext    – optional italic hint below the header row
 * cardCount  – how many skeleton cards to show below
 * cardLines  – lines per skeleton card
 */
export function TabLoading({ label = 'Loading…', subtext = null, cardCount = 3, cardLines = 3 }) {
  return (
    <div className={styles.tabLoading}>
      <div className={styles.tabLoadingHeader}>
        <div className={styles.spinner} aria-hidden="true" />
        <span className={styles.tabLoadingLabel}>{label}</span>
      </div>
      {subtext && <p className={styles.tabLoadingSubtext}>{subtext}</p>}
      <div className={styles.list}>
        {Array.from({ length: cardCount }).map((_, i) => (
          <SkeletonCard key={i} lines={cardLines} />
        ))}
      </div>
    </div>
  )
}
