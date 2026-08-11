import { useEffect, useState } from 'react'
import { NAV_TABS } from '../../constants/app'
import { useApp } from '../../context/AppContext'
import styles from './Header.module.css'

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="5"/>
      <line x1="12" y1="1" x2="12" y2="3"/>
      <line x1="12" y1="21" x2="12" y2="23"/>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
      <line x1="1" y1="12" x2="3" y2="12"/>
      <line x1="21" y1="12" x2="23" y2="12"/>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
    </svg>
  )
}

export default function Header({
  activeTab,
  onTabChange,
  reportAvailable = false,
  onNewVerification,
}) {
  const { username, logout, openProfileModal, theme, toggleTheme } = useApp()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [activeTab])

  useEffect(() => {
    if (!menuOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    const handleResize = () => {
      if (window.innerWidth > 900) setMenuOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
    }
  }, [menuOpen])

  const handleTabChange = (tabId) => {
    onTabChange(tabId)
    setMenuOpen(false)
  }

  const handleNewVerification = () => {
    onNewVerification?.()
    setMenuOpen(false)
  }

  const handleProfile = () => {
    openProfileModal()
    setMenuOpen(false)
  }

  const handleLogout = () => {
    setMenuOpen(false)
    logout()
  }

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <div className={styles.logo}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M9 1.5L2.25 4.5v4.5c0 3.728 2.876 7.218 6.75 8.25 3.874-1.032 6.75-4.522 6.75-8.25V4.5L9 1.5Z" stroke="white" strokeWidth="1.4" strokeLinejoin="round"/>
              <path d="M6 9l2 2 4-4" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div className={styles.brandText}>
            <h1 className={styles.title}>AI Source Verification Assistant</h1>
            <p className={styles.subtitle}>A support tool for responsible academic writing</p>
          </div>
        </div>

        <button
          type="button"
          className={styles.menuToggle}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation-panel"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className={styles.menuIcon} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>

        <div
          id="primary-navigation-panel"
          className={`${styles.actions} ${menuOpen ? styles.actionsOpen : ''}`}
        >
          {onNewVerification && (
            <div className={styles.quickActions}>
              <button type="button" className={styles.newBtn} onClick={handleNewVerification}>
                ← New Text
              </button>
            </div>
          )}

          <nav className={styles.nav} aria-label="Main navigation">
            {NAV_TABS.map((tab) => {
              const disabled = tab.id === 'report' && !reportAvailable
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
                  onClick={() => handleTabChange(tab.id)}
                  disabled={disabled}
                  aria-current={activeTab === tab.id ? 'page' : undefined}
                >
                  {tab.label}
                </button>
              )
            })}
          </nav>

          <div className={styles.userActions}>
            <button
              type="button"
              className={styles.userMenuBtn}
              onClick={handleProfile}
              aria-label="Edit profile"
              title="Edit profile"
            >
              <span className={styles.userAvatar} aria-hidden="true">
                {(username || 'U').charAt(0).toUpperCase()}
              </span>
              <span className={styles.userNameText}>{username || 'User'}</span>
              <svg className={styles.chevron} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>
            <button
              type="button"
              className={styles.themeBtn}
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
            <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>

        {menuOpen && (
          <button
            type="button"
            className={styles.menuBackdrop}
            aria-label="Close navigation menu"
            onClick={() => setMenuOpen(false)}
          />
        )}
      </div>
    </header>
  )
}
