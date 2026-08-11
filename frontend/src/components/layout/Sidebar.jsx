import { Home, FileCheck2, Clock, HelpCircle, LogOut, Sun, Moon, User } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { NAV_TABS } from '../../constants/app'
import styles from './Sidebar.module.css'

const TAB_ICONS = {
  home:    <Home    size={18} strokeWidth={1.8} />,
  report:  <FileCheck2 size={18} strokeWidth={1.8} />,
  history: <Clock   size={18} strokeWidth={1.8} />,
  help:    <HelpCircle size={18} strokeWidth={1.8} />,
}

export default function Sidebar({ activeTab, onTabChange, reportAvailable, onNewVerification }) {
  const { username, logout, openProfileModal, theme, toggleTheme } = useApp()
  const initial = (username || 'U').charAt(0).toUpperCase()

  return (
    <nav className={styles.sidebar} aria-label="Main navigation">
      {/* Logo mark */}
      <div className={styles.logoWrap}>
        <div className={styles.logo} aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none">
            <path d="M9 1.5L2.25 4.5v4.5c0 3.728 2.876 7.218 6.75 8.25 3.874-1.032 6.75-4.522 6.75-8.25V4.5L9 1.5Z"
              stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M6 9l2 2 4-4" stroke="white" strokeWidth="1.5"
              strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>

      {/* Nav items */}
      <ul className={styles.nav} role="list">
        {NAV_TABS.filter(t => t.id !== 'about').map((tab) => {
          const disabled = tab.id === 'report' && !reportAvailable
          const isActive = activeTab === tab.id
          return (
            <li key={tab.id}>
              <button
                type="button"
                className={`${styles.navBtn} ${isActive ? styles.navBtnActive : ''}`}
                onClick={() => tab.id === 'home' && onNewVerification ? onNewVerification() : onTabChange(tab.id)}
                disabled={disabled}
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                title={tab.label}
              >
                {TAB_ICONS[tab.id]}
                <span className={styles.tooltip}>{tab.label}</span>
              </button>
            </li>
          )
        })}
      </ul>

      {/* Bottom actions */}
      <div className={styles.bottom}>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          {theme === 'dark'
            ? <Sun size={16} strokeWidth={1.8} />
            : <Moon size={16} strokeWidth={1.8} />
          }
        </button>

        <button
          type="button"
          className={styles.avatarBtn}
          onClick={openProfileModal}
          aria-label="Profile settings"
          title={username || 'Profile'}
        >
          <span className={styles.avatar}>{initial}</span>
          <span className={styles.tooltip}>{username || 'Profile'}</span>
        </button>

        <button
          type="button"
          className={`${styles.iconBtn} ${styles.logoutBtn}`}
          onClick={logout}
          aria-label="Logout"
          title="Logout"
        >
          <LogOut size={15} strokeWidth={1.8} />
        </button>
      </div>
    </nav>
  )
}
