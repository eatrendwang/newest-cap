import { useEffect } from 'react'
import GuidanceSection from '../report/GuidanceSection'
import styles from './AboutModal.module.css'

/** Same for every document — mirrors backend report_builder._GUIDANCE */
const VERIFICATION_STEPS = [
  'For each flagged claim, search for the cited source using Google Scholar or your library database.',
  'Check that the cited paper actually exists and that the author/year matches.',
  'Read the relevant section of the cited source and confirm it supports the claim.',
  'If a claim has no citation, consider whether it is general knowledge or needs a source.',
  'Use DOI links (https://doi.org/<DOI>) to access papers directly.',
  'If a reference cannot be found, consider whether it may have been generated incorrectly by an AI tool.',
  'This tool provides guidance only — it is not a definitive detector of errors or misconduct.',
]

export default function AboutModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className={styles.overlay}
      role="presentation"
      onClick={onClose}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>

        <p className={styles.label}>About</p>
        <h2 id="about-modal-title" className={styles.title}>
          AI Source Verification Assistant
        </h2>
        <p className={styles.desc}>
          A support tool for responsible academic writing. It helps students identify claims and
          references that may need checking.
        </p>

        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Verification Steps</h3>
          <p className={styles.sectionHint}>
            The same steps apply to every document — how to manually confirm the sources and
            citations flagged by the automated analysis.
          </p>
          <GuidanceSection guidance={VERIFICATION_STEPS} compact embedded />
        </div>
      </div>
    </div>
  )
}
