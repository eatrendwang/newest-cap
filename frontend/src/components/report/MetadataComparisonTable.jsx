import styles from './MetadataComparisonTable.module.css'

/**
 * Phase 1 shell — metadata comparison table (H19AALMOND-17).
 * Renders rows when provided; otherwise shows an empty-state placeholder.
 */
export default function MetadataComparisonTable({ rows = null, title = 'Metadata comparison' }) {
  const list = Array.isArray(rows) ? rows : []

  return (
    <div className={styles.wrap} aria-label={title}>
      <h4 className={styles.title}>{title}</h4>
      {list.length === 0 ? (
        <p className={styles.empty}>
          No comparison data yet. This table will fill when the backend provides{' '}
          <code>comparison_rows</code>, or when a frontend fallback is available.
        </p>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Field</th>
              <th>Yours</th>
              <th>Retrieved</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((row) => (
              <tr key={`${row.field}-${row.status}`}>
                <td>{row.field || '—'}</td>
                <td>{row.yours ?? '—'}</td>
                <td>{row.retrieved ?? '—'}</td>
                <td>
                  <span className={`${styles.status} ${styles[`status_${row.status}`] || ''}`}>
                    {row.status || '—'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
