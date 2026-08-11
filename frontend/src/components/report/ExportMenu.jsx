import { useEffect, useRef, useState } from 'react'
import {
  exportReportAsHtml,
  exportReportAsJson,
  exportReportAsPdf,
} from '../../services/exportReport'
import styles from './ExportMenu.module.css'

const FORMATS = [
  { id: 'json', label: 'JSON', run: exportReportAsJson },
  { id: 'html', label: 'HTML', run: exportReportAsHtml },
  { id: 'pdf', label: 'PDF (print)', run: exportReportAsPdf },
]

export default function ExportMenu({ analysis, disabled = false, onExportSuccess }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState(null)
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDoc = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const runExport = (format) => {
    setError(null)
    setOpen(false)
    try {
      format.run(analysis)
      onExportSuccess?.(`Report exported as ${format.label} successfully!`)
    } catch (err) {
      const msg = err?.message || 'Export failed'
      setError(msg)
      setTimeout(() => setError(null), 5000)
    }
  }

  return (
    <div className={styles.wrap} ref={rootRef}>
      <button
        type="button"
        className={styles.btn}
        disabled={disabled || !analysis}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Export report ▾
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={styles.item}
              role="menuitem"
              onClick={() => runExport(f)}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}