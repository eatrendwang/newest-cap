import styles from './DisclaimerBanner.module.css'

export default function DisclaimerBanner() {
  return (
    <div className={styles.banner} role="note">
      <span className={styles.icon} aria-hidden="true">ℹ</span>
      <p>
        <strong>Heads up:</strong> This is a source-checking and learning support tool —{' '}
        <strong>NOT a misconduct detector or plagiarism detector.</strong> It is designed to help
        you reflect on your citations and strengthen your academic writing.
      </p>
    </div>
  )
}
