import { useMemo, useState } from 'react'
import StatusBadge from '../ui/StatusBadge'
import CitationDetailDrawer from './CitationDetailDrawer'
import CitationsSection from './CitationsSection'
import ReferencesSection from './ReferencesSection'
import styles from './ReportView.module.css'

function getTabCount(tabId, analysis) {
  switch (tabId) {
    case 'citations':
      return analysis.inTextCitations.length
    case 'references':
      return analysis.referenceEntries.length
    default:
      return 0
  }
}

const TABS = [
  { id: 'citations', label: 'In-Text Citations', story: 'ALMOND-11' },
  { id: 'references', label: 'Reference List', story: 'ALMOND-12' },
]

export default function ReportView({ analysis }) {
  const [activeTab, setActiveTab] = useState('citations')
  const [selectedReferenceId, setSelectedReferenceId] = useState(null)

  const metadataByRefId = useMemo(() => {
    const map = {}
    for (const check of analysis.metadataChecks ?? []) {
      map[check.referenceId] = check
    }
    return map
  }, [analysis.metadataChecks])

  const doiByRefId = useMemo(() => {
    const map = {}
    for (const item of analysis.doiValidations ?? []) {
      map[item.referenceId] = item
    }
    return map
  }, [analysis.doiValidations])

  const selectedReference = useMemo(
    () => analysis.referenceEntries.find((r) => r.id === selectedReferenceId) ?? null,
    [analysis.referenceEntries, selectedReferenceId],
  )

  const selectedMetadata = metadataByRefId[selectedReferenceId] ?? null
  const selectedDoi = doiByRefId[selectedReferenceId] ?? null

  const openReference = (referenceId) => {
    setSelectedReferenceId(referenceId)
  }

  const storySummary = analysis.storySummary ?? {
    inTextCitations: analysis.inTextCitations?.length ?? 0,
    referenceEntries: analysis.referenceEntries?.length ?? 0,
    databaseMatches: 0,
    doiMissing: 0,
  }

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <div className={styles.topRow}>
          <div>
            <h2 className={styles.heading}>Citation &amp; Reference Analysis</h2>
            <p className={styles.subheading}>
              {analysis.documentName} — verified just now
            </p>
          </div>
          {analysis.citationStyleDetected ? (
            <StatusBadge variant="ok" className={styles.styleBadge}>
              Style detected: {analysis.detectedStyleLabel}
            </StatusBadge>
          ) : (
            <StatusBadge variant="check">Citation style: not detected</StatusBadge>
          )}
        </div>

        <div className={styles.summaryGrid}>
          <div className={styles.summaryCard}>
            <span className={styles.summaryValue}>{storySummary.inTextCitations}</span>
            <span className={styles.summaryLabel}>In-text citations</span>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryValue}>{storySummary.referenceEntries}</span>
            <span className={styles.summaryLabel}>Reference entries</span>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryValue}>{storySummary.databaseMatches}</span>
            <span className={styles.summaryLabel}>Database matches</span>
          </div>
          <div className={`${styles.summaryCard} ${styles.summaryCardHighlight}`}>
            <span className={styles.summaryValue}>{storySummary.doiMissing}</span>
            <span className={styles.summaryLabel}>DOI gaps to review</span>
          </div>
        </div>

        <div className={styles.note} role="note">
          <span aria-hidden="true">ℹ</span>
          <p>
            Results are for learning support only — they show what was detected and what may need
            checking. Manual review of sources is always essential.
          </p>
        </div>

        <nav className={styles.tabs} aria-label="Analysis sections">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
              <span className={styles.tabCount}>{getTabCount(tab.id, analysis)}</span>
            </button>
          ))}
        </nav>

        <div className={styles.panel}>
          {activeTab === 'citations' && (
            <CitationsSection
              citations={analysis.inTextCitations}
              onSelectReference={(id) => {
                setActiveTab('references')
                openReference(id)
              }}
            />
          )}
          {activeTab === 'references' && (
            <ReferencesSection
              references={analysis.referenceEntries}
              metadataByRefId={metadataByRefId}
              doiByRefId={doiByRefId}
              selectedReferenceId={selectedReferenceId}
              onSelectReference={openReference}
            />
          )}
        </div>
      </div>

      <CitationDetailDrawer
        reference={selectedReference}
        metadataCheck={selectedMetadata}
        doiValidation={selectedDoi}
        onClose={() => setSelectedReferenceId(null)}
      />
    </div>
  )
}
