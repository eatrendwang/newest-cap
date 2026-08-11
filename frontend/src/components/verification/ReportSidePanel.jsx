import { useEffect, useMemo, useRef, useState } from 'react'
import ClaimsSection from '../report/ClaimsSection'
import CitationsReportSection from '../report/CitationsReportSection'
import ExportMenu from '../report/ExportMenu'
import GuidanceSection from '../report/GuidanceSection'
import ReportSummarySection from '../report/ReportSummarySection'
import SeverityFilter from '../report/SeverityFilter'
import SeverityLegend from '../report/SeverityLegend'
import WarningsSection from '../report/WarningsSection'
import { countBySeverity, filterAndSortBySeverity } from '../../utils/severity'
import ReportAccordionSection from './ReportAccordionSection'
import styles from './ReportSidePanel.module.css'

const SECTIONS = [
  {
    id: 'warnings',
    title: 'Warnings',
    description: 'All flagged issues from claim, citation, and database checks.',
  },
  {
    id: 'claims',
    title: 'Claims',
    description: 'Factual assertions extracted and linked to citations.',
  },
  {
    id: 'citations',
    title: 'Citations',
    description: 'Parsed citations with DOI and database verification.',
  },
  {
    id: 'guidance',
    title: 'Manual Verification Steps',
    description: 'How to manually confirm flagged sources.',
  },
]

function sectionForSelection(selectedClaimId, selectedCitationId) {
  if (selectedClaimId) return 'claims'
  if (selectedCitationId) return 'citations'
  return null
}

export default function ReportSidePanel({
  analysis,
  selectedClaimId,
  selectedCitationId,
  selectedWarningIndex,
  onSelectClaim,
  onSelectCitation,
  onSelectWarning,
}) {
  const [openSections, setOpenSections] = useState({
    warnings: true,
    claims: false,
    citations: false,
    guidance: false,
  })
  const [severityFilter, setSeverityFilter] = useState('all')

  const filteredWarnings = useMemo(
    () => filterAndSortBySeverity(analysis.warnings ?? [], severityFilter),
    [analysis.warnings, severityFilter],
  )
  const filteredClaims = useMemo(
    () => filterAndSortBySeverity(analysis.claims ?? [], severityFilter),
    [analysis.claims, severityFilter],
  )
  const filteredCitations = useMemo(
    () => filterAndSortBySeverity(analysis.citations ?? [], severityFilter),
    [analysis.citations, severityFilter],
  )

  const severityCounts = useMemo(
    () =>
      countBySeverity([
        ...(analysis.warnings ?? []),
        ...(analysis.claims ?? []),
        ...(analysis.citations ?? []),
      ]),
    [analysis.warnings, analysis.claims, analysis.citations],
  )

  const visibleTotal =
    filteredWarnings.length + filteredClaims.length + filteredCitations.length

  useEffect(() => {
    const section = sectionForSelection(selectedClaimId, selectedCitationId)
    if (section) {
      setOpenSections((prev) => ({ ...prev, [section]: true }))
    }
  }, [selectedClaimId, selectedCitationId])

  const toggleSection = (id) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const bodyRef = useRef(null)
  const toolbarRef = useRef(null)

  const handleSelectWarning = (filteredIndex) => {
    const warning = filteredWarnings[filteredIndex]
    if (!warning || !onSelectWarning) return
    const originalIndex = (analysis.warnings ?? []).indexOf(warning)
    onSelectWarning(originalIndex >= 0 ? originalIndex : filteredIndex)
  }

  const handleBackToTop = () => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    toolbarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar} ref={toolbarRef}>
        <div>
          <h2 className={styles.title}>Verification Report</h2>
          <p className={styles.subtitle}>
            {analysis.documentName}
            {analysis.uploadMeta?.wordCount != null && (
              <> · {analysis.uploadMeta.wordCount.toLocaleString()} words</>
            )}
            {analysis.cacheStats && (
              <> · cache {analysis.cacheStats.cached_entries} entries</>
            )}
            {analysis.detectedStyle && <> · Style: {analysis.detectedStyle}</>}
          </p>
        </div>
        <div className={styles.toolbarActions}>
          <ExportMenu analysis={analysis} />
          <button
            type="button"
            className={styles.backToTopBtn}
            onClick={handleBackToTop}
            aria-label="Back to top of report panel"
          >
            Back to top
          </button>
        </div>
      </div>

      <div className={styles.body} ref={bodyRef}>
        <div className={styles.note} role="note">
          <span aria-hidden="true">ℹ</span>
          <p>
            Results support learning — they show what was detected and what may need checking.
            Manual review is always essential.
          </p>
        </div>

        <ReportSummarySection summary={analysis.summary} stats={analysis.stats} detectedStyle={analysis.detectedStyle} />

        <SeverityFilter
          value={severityFilter}
          onChange={setSeverityFilter}
          counts={severityCounts}
          totalVisible={visibleTotal}
          totalAll={severityCounts.all}
        />
        <SeverityLegend scope="claims" compact />

        <div className={styles.accordion}>
          <ReportAccordionSection
            id="warnings"
            title={SECTIONS[0].title}
            count={`${filteredWarnings.length} items`}
            description={SECTIONS[0].description}
            isOpen={openSections.warnings}
            onToggle={() => toggleSection('warnings')}
          >
            <WarningsSection
              warnings={filteredWarnings}
              selectedWarningIndex={
                selectedWarningIndex == null
                  ? null
                  : filteredWarnings.indexOf(analysis.warnings[selectedWarningIndex])
              }
              onSelectWarning={handleSelectWarning}
              embedded
            />
          </ReportAccordionSection>

          <ReportAccordionSection
            id="claims"
            title={SECTIONS[1].title}
            count={`${filteredClaims.length} claims`}
            description={SECTIONS[1].description}
            isOpen={openSections.claims}
            onToggle={() => toggleSection('claims')}
          >
            <ClaimsSection
              claims={filteredClaims}
              selectedClaimId={selectedClaimId}
              onSelectClaim={onSelectClaim}
              embedded
            />
          </ReportAccordionSection>

          <ReportAccordionSection
            id="citations"
            title={SECTIONS[2].title}
            count={`${filteredCitations.length} citations`}
            description={SECTIONS[2].description}
            isOpen={openSections.citations}
            onToggle={() => toggleSection('citations')}
          >
            <CitationsReportSection
              citations={filteredCitations}
              selectedCitationId={selectedCitationId}
              onSelectCitation={onSelectCitation}
              embedded
            />
          </ReportAccordionSection>

          <ReportAccordionSection
            id="guidance"
            title={SECTIONS[3].title}
            count={`${analysis.guidance.length} steps`}
            description={SECTIONS[3].description}
            isOpen={openSections.guidance}
            onToggle={() => toggleSection('guidance')}
          >
            <GuidanceSection guidance={analysis.guidance} embedded />
          </ReportAccordionSection>
        </div>
      </div>
    </div>
  )
}
