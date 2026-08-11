import { useCallback, useRef, useState } from 'react'
import { DEFAULT_CITATION_STYLE } from '../../constants/citationStyles'
import { SAMPLE_DOCUMENT } from '../../constants/sampleDocument'
import { MAX_CHAR_LIMIT } from '../../constants/app'
import CitationStyleSelect from '../ui/CitationStyleSelect'
import DisclaimerBanner from '../ui/DisclaimerBanner'
import FormatChips from '../ui/FormatChips'
import styles from './HomeView.module.css'

const ACCEPTED_EXTENSIONS = ['.txt', '.pdf', '.docx']

export default function HomeView({ onRunVerification, disabled = false }) {
  const [text, setText] = useState('')
  const [docTitle, setDocTitle] = useState('')
  const [citationStyle, setCitationStyle] = useState(DEFAULT_CITATION_STYLE)
  const [uploadedFile, setUploadedFile] = useState(null)
  const [uploadedFileName, setUploadedFileName] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const [showValidation, setShowValidation] = useState(false)
  const fileInputRef = useRef(null)

  const hasContent = text.trim().length > 0 || uploadedFile !== null

  const clearUpload = () => {
    setUploadedFile(null)
    setUploadedFileName(null)
  }

  const loadSample = () => {
    setText(SAMPLE_DOCUMENT)
    clearUpload()
    setShowValidation(false)
  }

  const readTextFilePreview = useCallback((file) => {
    const reader = new FileReader()
    reader.onload = () => {
      setText(String(reader.result || ''))
    }
    reader.readAsText(file)
  }, [])

  const handleFile = useCallback(
    (file) => {
      if (!file) return
      const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'))
      if (!ACCEPTED_EXTENSIONS.includes(ext)) return

      setUploadedFile(file)
      setUploadedFileName(file.name)
      setShowValidation(false)

      if (ext === '.txt') {
        readTextFilePreview(file)
      } else {
        setText('')
      }
    },
    [readTextFilePreview],
  )

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    handleFile(event.dataTransfer.files?.[0])
  }

  const handleRun = () => {
    if (!hasContent) {
      setShowValidation(true)
      return
    }
    setShowValidation(false)
    onRunVerification({
      text: uploadedFile ? '' : text,
      file: uploadedFile,
      fileName: uploadedFile ? (uploadedFileName || uploadedFile.name) : (docTitle.trim() || 'Pasted text'),
      citationStyle,
      modelProvider: 'deepseek',
    })
  }

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <DisclaimerBanner />

        <section>
          <h2 className={styles.heroTitle}>Verify Claims &amp; Citations in Your Academic Writing</h2>
          <p className={styles.heroSubtitle}>
            Paste or upload your draft text and this tool will help you check whether your claims are
            well-supported, your citations are correctly formatted, and your reference list is
            consistent.
          </p>
        </section>

        <section className={styles.pasteSection}>
          {!uploadedFile && (
            <div className={styles.titleRow}>
              <label className={styles.fieldLabel} htmlFor="doc-title">
                Document title
                <span className={styles.fieldHint}> (optional)</span>
              </label>
              <input
                id="doc-title"
                type="text"
                className={styles.titleInput}
                placeholder="e.g. My Research Paper"
                maxLength={120}
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                disabled={disabled}
              />
            </div>
          )}
          <label className={styles.fieldLabel} htmlFor="paste-text">
            Paste text
            <span
              className={styles.fieldHint}
              style={{
                color: text.length >= MAX_CHAR_LIMIT * 0.96 ? '#ef4444' : 'inherit',
                fontWeight: text.length > 0 ? '600' : 'normal',
              }}
            >
              {` (${text.length.toLocaleString()} / ${MAX_CHAR_LIMIT.toLocaleString()} characters)`}
            </span>
          </label>
          <textarea
            id="paste-text"
            className={styles.textarea}
            placeholder="Paste your academic text here..."
            maxLength={MAX_CHAR_LIMIT}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              if (e.target.value.trim()) {
                setShowValidation(false)
                clearUpload()
              }
            }}
            disabled={disabled || Boolean(uploadedFile && !text)}
          />
        </section>

        <div className={styles.divider}>or upload a file</div>

        <section className={styles.uploadSection}>
          <div
            className={`${styles.dropzone} ${isDragging ? styles.dropzoneDragging : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                fileInputRef.current?.click()
              }
            }}
          >
            {uploadedFileName ? (
              <div className={styles.fileRow}>
                <span aria-hidden="true">📄</span>
                <span>{uploadedFileName}</span>
                {uploadedFile?.name?.toLowerCase().endsWith('.pdf') ||
                uploadedFile?.name?.toLowerCase().endsWith('.docx') ? (
                  <span className={styles.fileNote}>Text extracted when you run verification</span>
                ) : null}
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={(e) => {
                    e.stopPropagation()
                    clearUpload()
                    setText('')
                  }}
                >
                  Remove
                </button>
              </div>
            ) : (
              <>
                <span className={styles.dropzoneIcon} aria-hidden="true">⬆️</span>
                <p className={styles.dropzoneText}>
                  Drag &amp; drop your file here, or <strong>click to browse</strong>
                </p>
                <p className={styles.dropzoneHint}>
                  Supports .txt, .pdf, and .docx (up to {MAX_CHAR_LIMIT.toLocaleString()} characters)
                </p>
              </>
            )}
          </div>
          <FormatChips />
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.docx,.pdf"
            className={styles.hiddenInput}
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </section>

        <div className={styles.sampleRow}>
          <button type="button" className={styles.sampleLink} onClick={loadSample}>
            Try a sample document
          </button>
          <span className={styles.sampleNote}>— Sample is synthetic for demonstration</span>
        </div>

        <CitationStyleSelect
          value={citationStyle}
          onChange={setCitationStyle}
          disabled={disabled}
        />

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={handleRun}
            disabled={disabled}
          >
            Run Verification
          </button>
          {showValidation && (
            <p className={styles.validation} role="alert">
              <span aria-hidden="true">⚠</span>
              Please paste or upload text before running verification.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
