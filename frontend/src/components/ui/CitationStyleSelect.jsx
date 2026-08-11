import { CITATION_STYLES } from '../../constants/citationStyles'
import styles from './CitationStyleSelect.module.css'

export default function CitationStyleSelect({ value, onChange, disabled = false }) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor="citation-style">
        Citation style
      </label>
      <div className={styles.selectWrap}>
        <select
          id="citation-style"
          className={styles.select}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          {CITATION_STYLES.map((style) => (
            <option key={style.value} value={style.value}>
              {style.label}
            </option>
          ))}
        </select>
        <span className={styles.chevron} aria-hidden="true">▾</span>
      </div>
      <p className={styles.hint}>Select manually if auto-detect is uncertain.</p>
    </div>
  )
}
