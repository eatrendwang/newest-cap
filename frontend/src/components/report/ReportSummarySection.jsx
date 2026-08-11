import styles from './ReportSummarySection.module.css'

const STAT_ITEMS = [
  { key: 'totalClaims', label: 'Claims identified' },
  { key: 'claimsWithCitations', label: 'Claims with citations' },
  { key: 'claimsWithoutCitations', label: 'Claims without citations' },
  { key: 'totalCitations', label: 'Citations found' },
  { key: 'citationsVerified', label: 'Citations verified' },
  { key: 'citationsFlagged', label: 'Citations flagged' },
]

const STYLE_LABEL = {
  apa: 'APA',
  harvard: 'Harvard',
  ieee: 'IEEE',
  auto: 'Auto',
  unknown: 'Unknown',
}

export default function ReportSummarySection({ summary, stats, detectedStyle }) {
  return (
    <section className={styles.section} aria-labelledby="report-summary-heading">
      <div className={styles.headingRow}>
        <h3 id="report-summary-heading" className={styles.heading}>
          Analysis Summary
        </h3>
        {detectedStyle && (
          <span className={styles.styleBadge}>
            Citation style: {STYLE_LABEL[detectedStyle] ?? detectedStyle.toUpperCase()}
          </span>
        )}
      </div>
      {summary && <p className={styles.summary}>{summary}</p>}
      <div className={styles.grid}>
        {STAT_ITEMS.map(({ key, label }) => (
          <div
            key={key}
            className={`${styles.card} ${key === 'citationsFlagged' || key === 'claimsWithoutCitations' ? styles.cardHighlight : ''}`}
          >
            <span className={styles.value}>{stats[key] ?? 0}</span>
            <span className={styles.label}>{label}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
