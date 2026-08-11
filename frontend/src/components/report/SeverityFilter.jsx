import { SEVERITY_FILTER_OPTIONS } from '../../constants/warningLevels'
import styles from './SeverityFilter.module.css'

/**
 * Severity filter — filters report lists by warning_level (H19AALMOND-24).
 */
export default function SeverityFilter({
  value = 'all',
  onChange,
  disabled = false,
  counts = null,
  totalVisible = null,
  totalAll = null,
}) {
  return (
    <div className={styles.bar} role="group" aria-label="Filter by warning level">
      <span className={styles.label}>Severity</span>
      <div className={styles.options}>
        {SEVERITY_FILTER_OPTIONS.map((opt) => {
          const count = counts?.[opt.value]
          return (
            <button
              key={opt.value}
              type="button"
              className={`${styles.chip} ${value === opt.value ? styles.chipActive : ''}`}
              onClick={() => onChange?.(opt.value)}
              disabled={disabled}
              aria-pressed={value === opt.value}
            >
              {opt.label}
              {typeof count === 'number' && <span className={styles.count}>{count}</span>}
            </button>
          )
        })}
      </div>
      {totalVisible != null && totalAll != null && (
        <span className={styles.hint}>
          Showing {totalVisible} of {totalAll}
        </span>
      )}
    </div>
  )
}
