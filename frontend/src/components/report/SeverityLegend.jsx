import { WARNING_LEVEL_LEGEND, getWarningShortCopy } from '../../constants/warningLevels'
import styles from './SeverityLegend.module.css'

/**
 * Phase 1 shell — reusable severity legend (Claims/Citations scope).
 * DocumentPanel keeps its own bottom-left legend; this is for Report panels.
 */
export default function SeverityLegend({ scope = 'claims', compact = false }) {
  return (
    <div className={`${styles.legend} ${compact ? styles.compact : ''}`} aria-label="Warning level legend">
      <span className={styles.title}>Warning levels</span>
      <div className={styles.items}>
        {WARNING_LEVEL_LEGEND.map((item) => (
          <div
            key={item.level}
            className={styles.item}
            title={getWarningShortCopy(item.level, scope)}
          >
            <span className={`${styles.swatch} ${styles[`swatch_${item.level}`]}`} />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
