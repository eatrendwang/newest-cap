import styles from './Footer.module.css'

export default function Footer({ backendHealth }) {
  const isHealthy = backendHealth?.status === 'ok'

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p className={styles.text}>Educational support tool — not a misconduct detector</p>
        <div className={styles.meta}>
          {backendHealth && (
            <span
              className={`${styles.health} ${isHealthy ? styles.healthOk : styles.healthDown}`}
              title={isHealthy ? 'Backend is reachable' : 'Backend unavailable'}
            >
              API {isHealthy ? 'online' : 'offline'}
            </span>
          )}
          <span className={styles.version}>v1.0</span>
        </div>
      </div>
    </footer>
  )
}
