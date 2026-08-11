import { useCallback, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { REPORT_LAYOUT } from '../../constants/app'
import VerificationDetailDrawer from '../report/VerificationDetailDrawer'
import CitationAnalysisPanel from './CitationAnalysisPanel'
import DocumentPanel from './DocumentPanel'
import ReportSidePanel from './ReportSidePanel'
import styles from './CombinedVerificationView.module.css'

export default function CombinedVerificationView({
  analysis = null,
  flowState = null,
  pendingSourceText = '',
  onCancel,
  onRetry,
}) {
  const [selectedClaimId, setSelectedClaimId] = useState(null)
  const [selectedCitationId, setSelectedCitationId] = useState(null)
  const [selectedWarningIndex, setSelectedWarningIndex] = useState(null)
  const [selectedReferenceId, setSelectedReferenceId] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const useTwoTabLayout = REPORT_LAYOUT === 'two-tab'

  // Derive display values: prefer complete analysis, fall back to streaming data
  const documentName = analysis?.documentName ?? flowState?.documentName ?? ''
  const sourceText   = analysis?.sourceText   ?? flowState?.sourceText ?? pendingSourceText ?? ''
  const annotatedText = analysis?.annotatedText ?? null
  const claims    = analysis?.claims    ?? []
  const citations = analysis?.citations ?? []

  const selectedClaim = useMemo(
    () => claims.find((c) => c.id === selectedClaimId) ?? null,
    [claims, selectedClaimId],
  )

  const selectedCitation = useMemo(
    () => citations.find((c) => c.id === selectedCitationId) ?? null,
    [citations, selectedCitationId],
  )

  const handleSelectClaim = useCallback((claimId) => {
    setSelectedClaimId(claimId)
    setSelectedCitationId(null)
    setSelectedReferenceId(null)
    setSelectedWarningIndex(null)
    setDrawerOpen(true)
  }, [])

  const handleSelectCitation = useCallback((citationId) => {
    setSelectedCitationId(citationId)
    setSelectedClaimId(null)
    setSelectedReferenceId(null)
    setSelectedWarningIndex(null)
    if (!useTwoTabLayout) setDrawerOpen(true)
  }, [useTwoTabLayout])

  const handleSelectReference = useCallback((referenceId) => {
    setSelectedReferenceId(referenceId)
    if (referenceId) {
      const ref = analysis?.referenceEntries?.find((r) => r.id === referenceId)
      const citationId = ref?.citationIds?.[0] ?? referenceId
      setSelectedCitationId(citationId)
      setSelectedClaimId(null)
    } else {
      setSelectedCitationId(null)
    }
  }, [analysis?.referenceEntries])

  const handleSelectWarning = (index) => {
    setSelectedWarningIndex(index)
    setDrawerOpen(false)
  }

  const handleHighlightClick = useCallback(({ kind, id }) => {
    if (!id) return
    if (kind === 'claim') {
      handleSelectClaim(id)
      return
    }
    if (kind === 'citation' || kind === 'reference') {
      const ref = analysis?.referenceEntries?.find(
        (r) => r.id === id || r.citationIds?.includes(id),
      )
      const isInText = (analysis?.inTextCitations ?? []).some((c) => c.id === id)
      if (kind === 'reference' || (ref && !isInText)) {
        handleSelectReference(ref?.id ?? id)
        return
      }
      handleSelectCitation(id)
    }
  }, [
    analysis?.inTextCitations,
    analysis?.referenceEntries,
    handleSelectClaim,
    handleSelectCitation,
    handleSelectReference,
  ])

  const closeDrawer = () => {
    setDrawerOpen(false)
    setSelectedClaimId(null)
    setSelectedCitationId(null)
    setSelectedReferenceId(null)
  }

  const showLegacyDrawer = drawerOpen && !useTwoTabLayout && (selectedClaim || selectedCitation)

  return (
    <div className={styles.page}>
      <motion.div
        className={styles.left}
        initial={{ opacity: 0, x: -18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32, mass: 0.8 }}
      >
        <DocumentPanel
          documentName={documentName}
          sourceText={sourceText}
          annotatedText={annotatedText}
          streamPhase={flowState?.streamPhase ?? null}
          selectionActive={Boolean(selectedClaimId || selectedCitationId || selectedReferenceId)}
          selectedClaimId={selectedClaimId}
          selectedCitationId={selectedCitationId}
          claims={claims}
          citations={citations}
          onHighlightClick={handleHighlightClick}
        />
      </motion.div>

      <motion.div
        className={styles.right}
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32, mass: 0.8, delay: 0.05 }}
      >
        {useTwoTabLayout ? (
          <CitationAnalysisPanel
            analysis={analysis}
            flowState={flowState}
            selectedClaimId={selectedClaimId}
            selectedCitationId={selectedCitationId}
            selectedReferenceId={selectedReferenceId}
            onSelectClaim={handleSelectClaim}
            onSelectCitation={handleSelectCitation}
            onSelectReference={handleSelectReference}
            onCancel={onCancel}
            onRetry={onRetry}
          />
        ) : (
          <ReportSidePanel
            analysis={analysis}
            selectedClaimId={selectedClaimId}
            selectedCitationId={selectedCitationId}
            selectedWarningIndex={selectedWarningIndex}
            onSelectClaim={handleSelectClaim}
            onSelectCitation={handleSelectCitation}
            onSelectWarning={handleSelectWarning}
          />
        )}
      </motion.div>

      {showLegacyDrawer && (
        <VerificationDetailDrawer
          claim={selectedClaim}
          citation={selectedCitation}
          citations={citations}
          onClose={closeDrawer}
        />
      )}
    </div>
  )
}
