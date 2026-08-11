import styles from './ReportAccordionSection.module.css'

export default function ReportAccordionSection({
  id,
  title,
  story,
  count,
  description,
  isOpen,
  onToggle,
  children,
}) {
  const panelId = `report-accordion-${id}`

  return (
    <div className={styles.item}>
      <button
        type="button"
        className={`${styles.trigger} ${isOpen ? styles.triggerOpen : ''}`}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <div className={styles.main}>
          <div className={styles.titleRow}>
            <h3 className={styles.title}>{title}</h3>
            {story && <span className={styles.storyTag}>{story}</span>}
            {count != null && <span className={styles.count}>{count}</span>}
          </div>
          {!isOpen && description && (
            <p className={styles.description}>{description}</p>
          )}
        </div>
        <span className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ''}`} aria-hidden="true">
          ▾
        </span>
      </button>

      {isOpen && (
        <div id={panelId} className={styles.content} role="region" aria-label={title}>
          <div className={styles.contentInner}>{children}</div>
        </div>
      )}
    </div>
  )
}
