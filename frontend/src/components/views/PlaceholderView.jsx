import styles from './PlaceholderView.module.css'

export default function PlaceholderView({ title, description, sprintLabel = 'Sprint 2', stories = [] }) {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <p className={styles.label}>{title}</p>
        <h2 className={styles.title}>Coming in {sprintLabel}</h2>
        <p className={styles.body}>{description}</p>
        <span className={styles.badge}>Placeholder — Sprint 1 shell only</span>
        {stories.length > 0 && (
          <ul className={styles.storyList}>
            {stories.map((story) => (
              <li key={story}>{story}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
