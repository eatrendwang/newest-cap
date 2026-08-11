import { useEffect, useState } from 'react'
import {
  Clock,
  FileCheck2,
  HelpCircle,
  Home,
  LogOut,
  Moon,
  Sun,
  User,
  X,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import Sidebar from './Sidebar'
import styles from './AppShell.module.css'

const MOBILE_TABS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'report', label: 'Report', icon: FileCheck2 },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'help', label: 'Help', icon: HelpCircle },
]

function LlmDot({ label, configured, online, loading }) {
  const dotClass = loading ? styles.llmGray
    : !configured ? styles.llmGray
    : online ? styles.llmOk : styles.llmDown
  const tip = loading ? `${label} checking...`
    : !configured ? `${label} not configured`
    : online ? `${label} online` : `${label} offline`
  return (
    <span className={styles.llmBadge} title={tip}>
      <span className={`${styles.llmDot} ${dotClass} ${loading ? styles.llmPulse : ''}`} />
      <span className={styles.llmLabel}>{label}</span>
    </span>
  )
}

export default function AppShell({
  activeTab,
  onTabChange,
  reportAvailable,
  backendHealth,
  llmStatus,
  onNewVerification,
  children,
}) {
  const { username, logout, openProfileModal, theme, toggleTheme } = useApp()
  const [accountOpen, setAccountOpen] = useState(false)
  const initial = (username || 'U').charAt(0).toUpperCase()

  useEffect(() => {
    setAccountOpen(false)
  }, [activeTab])

  useEffect(() => {
    if (!accountOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setAccountOpen(false)
    }
    const handleResize = () => {
      if (window.innerWidth > 700) setAccountOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
    }
  }, [accountOpen])

  const handleMobileTabChange = (tab) => {
    setAccountOpen(false)
    if (tab.id === 'home' && onNewVerification) {
      onNewVerification()
      return
    }
    onTabChange(tab.id)
  }

  const handleProfile = () => {
    setAccountOpen(false)
    openProfileModal()
  }

  const handleLogout = () => {
    setAccountOpen(false)
    logout()
  }

  return (
    <div className={styles.shell}>
      <Sidebar
        activeTab={activeTab}
        onTabChange={onTabChange}
        reportAvailable={reportAvailable}
        onNewVerification={onNewVerification}
      />

      <div className={styles.body}>
        <header className={styles.topbar}>
          <div className={styles.topbarBrand}>
            <span className={styles.topbarTitle}>AI Source Verifier</span>
          </div>
          {llmStatus !== undefined && (
            <div className={styles.llmStatus}>
              <LlmDot
                label="DeepSeek"
                configured={llmStatus?.deepseek?.configured ?? false}
                online={llmStatus?.deepseek?.online ?? false}
                loading={llmStatus === null}
              />
              <LlmDot
                label="GPT"
                configured={llmStatus?.openai?.configured ?? false}
                online={llmStatus?.openai?.online ?? false}
                loading={llmStatus === null}
              />
            </div>
          )}
        </header>

        <main className={styles.main}>
          {children}
        </main>
      </div>

      {accountOpen && (
        <>
          <button
            type="button"
            className={styles.mobileAccountBackdrop}
            aria-label="Close account menu"
            onClick={() => setAccountOpen(false)}
          />
          <section
            id="mobile-account-panel"
            className={styles.mobileAccountPanel}
            role="dialog"
            aria-modal="true"
            aria-label="Account menu"
          >
            <div className={styles.mobileAccountHeader}>
              <div className={styles.mobileAccountIdentity}>
                <span className={styles.mobileAvatar} aria-hidden="true">{initial}</span>
                <div>
                  <span className={styles.mobileAccountLabel}>Signed in as</span>
                  <strong className={styles.mobileUsername}>{username || 'User'}</strong>
                </div>
              </div>
              <button
                type="button"
                className={styles.mobileCloseBtn}
                onClick={() => setAccountOpen(false)}
                aria-label="Close account menu"
              >
                <X size={18} strokeWidth={1.8} />
              </button>
            </div>

            <div className={styles.mobileAccountActions}>
              <button type="button" className={styles.mobileAccountAction} onClick={handleProfile}>
                <User size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  <strong>User centre</strong>
                  <small>View and edit your profile</small>
                </span>
              </button>
              <button type="button" className={styles.mobileAccountAction} onClick={toggleTheme}>
                {theme === 'dark'
                  ? <Sun size={18} strokeWidth={1.8} aria-hidden="true" />
                  : <Moon size={18} strokeWidth={1.8} aria-hidden="true" />
                }
                <span>
                  <strong>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</strong>
                  <small>Switch the appearance</small>
                </span>
              </button>
              <button
                type="button"
                className={`${styles.mobileAccountAction} ${styles.mobileLogoutAction}`}
                onClick={handleLogout}
              >
                <LogOut size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  <strong>Logout</strong>
                  <small>Sign out of this account</small>
                </span>
              </button>
            </div>
          </section>
        </>
      )}

      {/* Mobile bottom nav */}
      <nav className={styles.mobileNav} aria-label="Mobile navigation">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon
          const disabled = tab.id === 'report' && !reportAvailable
          return (
            <button
              key={tab.id}
              type="button"
              className={`${styles.mobileNavBtn} ${activeTab === tab.id && !accountOpen ? styles.mobileNavBtnActive : ''}`}
              onClick={() => !disabled && handleMobileTabChange(tab)}
              disabled={disabled}
              aria-label={tab.label}
              aria-current={activeTab === tab.id && !accountOpen ? 'page' : undefined}
            >
              <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          )
        })}
        <button
          type="button"
          className={`${styles.mobileNavBtn} ${accountOpen ? styles.mobileNavBtnActive : ''}`}
          onClick={() => setAccountOpen((open) => !open)}
          aria-label="Account"
          aria-expanded={accountOpen}
          aria-controls="mobile-account-panel"
        >
          <span className={styles.mobileNavAvatar} aria-hidden="true">{initial}</span>
          <span>Account</span>
        </button>
      </nav>
    </div>
  )
}
