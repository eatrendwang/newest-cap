import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import CombinedVerificationView from './components/verification/CombinedVerificationView'
import AppShell from './components/layout/AppShell'
import HomeView from './components/views/HomeView'
import HelpView from './components/views/HelpView'
import HistoryView from './components/views/HistoryView'
import AboutModal from './components/views/AboutModal'
import ProfileModal from './components/views/ProfileModal'
import Auth from './components/Auth'
import { useApp } from './context/AppContext'
import { useVerificationFlow } from './hooks/useVerificationFlow'
import { checkHealth, checkLlmStatus, fetchSessions, fetchReport, deleteSession } from './services/api'
import { buildHistoryEntry, buildHistoryEntryFromSession } from './services/reportHistory'
import { normalizeAnalysis } from './services/analysisAdapter'
import { AppContext } from './context/AppContext'
import styles from './App.module.css'

const MAX_HISTORY_ITEMS = 15

export default function App() {
  const {
    isloggedin,
    username,
    preferredStyle,
    login,
    logout,
    updateUserInfo,
    theme,
    toggleTheme,
  } = useApp()

  const [activeTab, setActiveTab] = useState('home')
  const [aboutOpen, setAboutOpen] = useState(false)

  // Keep modal state at the application level so it survives view changes.
  const [profileOpen, setProfileOpen] = useState(false)
  const openProfileModal = useCallback(() => setProfileOpen(true), [])
  const closeProfileModal = useCallback(() => setProfileOpen(false), [])

  const [analysisResult, setAnalysisResult] = useState(null)
  const [pendingSourceText, setPendingSourceText] = useState('')
  const [reportHistory, setReportHistory] = useState([])
  const [backendHealth, setBackendHealth] = useState(null)
  const [llmStatus, setLlmStatus] = useState(null)
  const lastPayloadRef = useRef(null)

  useEffect(() => {
    checkHealth()
      .then((data) => setBackendHealth(data))
      .catch(() => setBackendHealth({ status: 'unavailable' }))
  }, [])

  useEffect(() => {
    function fetchLlmStatus() {
      checkLlmStatus()
        .then(setLlmStatus)
        .catch(() => setLlmStatus(null))
    }
    fetchLlmStatus()
    const t = setInterval(fetchLlmStatus, 60_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!isloggedin) return
    fetchSessions(MAX_HISTORY_ITEMS)
      .then(({ sessions }) => {
        setReportHistory((prev) => {
          const currentIds = new Set(prev.map((e) => e.id))
          const backendEntries = sessions
            .filter((s) => s.has_result && !currentIds.has(s.session_id))
            .map(buildHistoryEntryFromSession)

          const updated = [...prev, ...backendEntries]
          return updated.slice(0, MAX_HISTORY_ITEMS)
        })
      })
      .catch(() => {})
  }, [isloggedin])

  const handleComplete = useCallback((submission) => {
    const analysis = submission.analysis
    setAnalysisResult(analysis)
    setReportHistory((prev) => {
      const entry = buildHistoryEntry(analysis)
      const withoutDup = prev.filter((h) => h.id !== entry.id)
      const updated = [entry, ...withoutDup]
      return updated.slice(0, MAX_HISTORY_ITEMS)
    })
    setActiveTab('report')
  }, [])

  const flow = useVerificationFlow({
    onComplete: handleComplete,
  })

  const handleRunVerification = useCallback(
    (payload) => {
      lastPayloadRef.current = payload
      setAnalysisResult(null)
      setPendingSourceText(payload.text || '')
      setActiveTab('report')
      flow.run(payload)
    },
    [flow],
  )

  const handleCancelProcessing = useCallback(() => {
    flow.reset()
    setActiveTab('home')
  }, [flow])

  const handleRetry = useCallback(() => {
    if (lastPayloadRef.current) {
      flow.retry(lastPayloadRef.current)
    }
  }, [flow])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [activeTab])

  const handleTabChange = useCallback((tabId) => {
    if (tabId === 'about') {
      setAboutOpen(true)
      return
    }
    setActiveTab(tabId)
  }, [])

  const handleNewVerification = useCallback(() => {
    setAnalysisResult(null)
    setPendingSourceText('')
    setActiveTab('home')
    flow.reset()
  }, [flow])

  const handleSelectHistory = useCallback(async (entry) => {
    if (!entry) return
    if (entry.analysis) {
      setAnalysisResult(entry.analysis)
      setActiveTab('report')
      return
    }
    try {
      const reportData = await fetchReport(entry.id)
      const annotated = reportData.annotated_text || ''
      const sourceText = annotated
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
      const analysis = normalizeAnalysis({
        sessionId: entry.id,
        documentName: entry.documentName,
        sourceText,
        verifyData: { annotated_text: annotated, detected_style: reportData.detected_style },
        reportData,
        uploadMeta: {
          citationStyle: entry.citationStyle || 'auto',
        },
      })
      setReportHistory((prev) =>
        prev.map((e) => (e.id === entry.id ? { ...e, analysis } : e))
      )
      setAnalysisResult(analysis)
      setActiveTab('report')
    } catch {
      // silently ignore
    }
  }, [])

  const handleDeleteHistory = useCallback(async (entryId) => {
    setReportHistory((prev) => prev.filter((e) => e.id !== entryId))
    try {
      await deleteSession(entryId)
    } catch {
      // silently ignore — record is already removed from local state
    }
  }, [])

  const contextValue = useMemo(
    () => ({
      isloggedin,
      username,
      preferredStyle,
      profileOpen,
      login,
      logout,
      updateUserInfo,
      openProfileModal,
      closeProfileModal,
      activeTab,
      verificationComplete: Boolean(analysisResult),
      reportHistory,
      setActiveTab,
      onNewVerification: handleNewVerification,
      theme,
      toggleTheme,
    }),
    [
      isloggedin,
      username,
      preferredStyle,
      profileOpen,
      login,
      logout,
      updateUserInfo,
      openProfileModal,
      closeProfileModal,
      activeTab,
      analysisResult,
      reportHistory,
      handleNewVerification,
      theme,
      toggleTheme,
    ],
  )

  const renderMain = () => {
    if (activeTab === 'home') {
      return (
        <HomeView
          onRunVerification={handleRunVerification}
          disabled={flow.phase === 'running'}
        />
      )
    }

    if (activeTab === 'report' && (analysisResult || flow.phase === 'running' || flow.phase === 'error')) {
      return (
        <CombinedVerificationView
          analysis={analysisResult}
          flowState={flow}
          pendingSourceText={pendingSourceText}
          onCancel={handleCancelProcessing}
          onRetry={handleRetry}
        />
      )
    }

    if (activeTab === 'history') {
      return (
        <HistoryView
          history={reportHistory}
          activeSessionId={analysisResult?.sessionId ?? null}
          onSelectEntry={handleSelectHistory}
          onDeleteEntry={handleDeleteHistory}
        />
      )
    }

    if (activeTab === 'help') {
      return <HelpView />
    }

    return null
  }

  if (!isloggedin) {
    return <Auth />
  }

  return (
    <AppContext.Provider value={contextValue}>
      <AppShell
        activeTab={activeTab}
        onTabChange={handleTabChange}
        reportAvailable={Boolean(analysisResult) || flow.phase === 'running'}
        backendHealth={backendHealth}
        llmStatus={llmStatus}
        onNewVerification={
          analysisResult || reportHistory.length > 0 ? handleNewVerification : undefined
        }
      >
        <motion.div
          key={activeTab}
          className={styles.view}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          {renderMain()}
        </motion.div>
      </AppShell>
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <ProfileModal open={profileOpen} onClose={closeProfileModal} />
    </AppContext.Provider>
  )
}
