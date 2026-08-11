import { useState, useCallback } from 'react'
import { formatHistoryTime } from '../../services/reportHistory'
import styles from './HistoryView.module.css'

function buildPageRange(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  if (current <= 4) return [1, 2, 3, 4, 5, '…', total]
  if (current >= total - 3) return [1, '…', total - 4, total - 3, total - 2, total - 1, total]
  return [1, '…', current - 1, current, current + 1, '…', total]
}

function Pagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null
  const pages = buildPageRange(currentPage, totalPages)
  return (
    <nav className={styles.pagination} aria-label="History pages">
      <button
        type="button"
        className={styles.pageArrow}
        disabled={currentPage === 1}
        onClick={() => onPageChange(currentPage - 1)}
        aria-label="Previous page"
      >
        ‹
      </button>
      <div className={styles.pageNumbers}>
        {pages.map((p, i) =>
          p === '…' ? (
            <span key={`ellipsis-${i}`} className={styles.ellipsis}>…</span>
          ) : (
            <button
              key={p}
              type="button"
              className={`${styles.pageNum} ${p === currentPage ? styles.pageNumActive : ''}`}
              onClick={() => onPageChange(p)}
              aria-current={p === currentPage ? 'page' : undefined}
            >
              {p}
            </button>
          )
        )}
      </div>
      <button
        type="button"
        className={styles.pageArrow}
        disabled={currentPage === totalPages}
        onClick={() => onPageChange(currentPage + 1)}
        aria-label="Next page"
      >
        ›
      </button>
    </nav>
  )
}

function DeleteConfirmDialog({ entry, onConfirm, onCancel }) {
  return (
    <div className={styles.dialogBackdrop} onClick={onCancel}>
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <h3 className={styles.dialogTitle}>Delete this record?</h3>
        <p className={styles.dialogBody}>
          <strong>{entry.documentName}</strong> will be removed from your history.
          This action cannot be undone.
        </p>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.cancelBtn} onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={styles.confirmBtn} onClick={onConfirm}>
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

export default function HistoryView({
  history = [],
  activeSessionId = null,
  onSelectEntry,
  onDeleteEntry,
}) {
  const [currentPage, setCurrentPage] = useState(1)
  const [pendingDelete, setPendingDelete] = useState(null)
  const itemsPerPage = 5

  const totalPages = Math.max(1, Math.ceil(history.length / itemsPerPage))
  const startIndex = (currentPage - 1) * itemsPerPage
  const displayHistory = history.slice(startIndex, startIndex + itemsPerPage)

  const handlePageChange = useCallback((page) => {
    setCurrentPage(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  function handleDeleteClick(e, entry) {
    e.stopPropagation()
    setPendingDelete(entry)
  }

  function handleConfirmDelete() {
    onDeleteEntry?.(pendingDelete.id)
    setPendingDelete(null)
    const remaining = history.length - 1
    const newTotalPages = Math.max(1, Math.ceil(remaining / itemsPerPage))
    if (currentPage > newTotalPages) setCurrentPage(newTotalPages)
  }

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <header className={styles.header}>
          <h2 className={styles.title}>Verification History</h2>
          <p className={styles.subtitle}>
            Past reports · {history.length} / 15 saved
          </p>
        </header>

        {history.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>No past reports yet</p>
            <p className={styles.emptyBody}>
              Run a verification from Home. Each completed run will appear here so you can reopen it.
            </p>
          </div>
        ) : (
          <>
            <ul className={styles.list}>
              {displayHistory.map((entry) => {
                const { date, time } = formatHistoryTime(entry.verifiedAt)
                const isActive = entry.id === activeSessionId
                return (
                  <li key={entry.id}>
                    <div className={`${styles.card} ${isActive ? styles.cardActive : ''}`}>
                      <button
                        type="button"
                        className={styles.cardMain}
                        onClick={() => onSelectEntry?.(entry)}
                      >
                        <div className={styles.cardTop}>
                          <span className={styles.docName}>{entry.documentName}</span>
                          {isActive && <span className={styles.badge}>Current</span>}
                        </div>
                        <div className={styles.meta}>
                          <span>
                            {date} · {time}
                          </span>
                          <span className={styles.issues}>
                            {entry.issueCount} issue{entry.issueCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        {entry.summary && <p className={styles.summary}>{entry.summary}</p>}
                      </button>
                      <button
                        type="button"
                        className={styles.deleteBtn}
                        title="Delete this record"
                        onClick={(e) => handleDeleteClick(e, entry)}
                      >
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                          <path d="M2 3.5h10M5.5 3.5V2.5a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 .5.5v1M5.5 6v4M8.5 6v4M3 3.5l.667 7.5A.5.5 0 0 0 4.162 11.5h5.676a.5.5 0 0 0 .495-.5L11 3.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>

            {totalPages > 1 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={handlePageChange}
              />
            )}
          </>
        )}
      </div>

      {pendingDelete && (
        <DeleteConfirmDialog
          entry={pendingDelete}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  )
}
