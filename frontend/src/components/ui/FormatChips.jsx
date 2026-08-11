import { UPLOAD_FORMATS } from '../../constants/app'
import styles from './FormatChips.module.css'

export default function FormatChips() {
  return (
    <div className={styles.row}>
      <span className={styles.label}>Supported formats:</span>
      {UPLOAD_FORMATS.map((format) => (
        <span
          key={format.ext}
          className={`${styles.chip} ${format.available ? styles.chipAvailable : ''}`}
          title={format.available ? 'Supported upload format' : 'Not yet supported'}
        >
          {format.label}
          {!format.available && <span className={styles.soon}>soon</span>}
        </span>
      ))}
    </div>
  )
}
