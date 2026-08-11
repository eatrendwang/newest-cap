import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { fetchProfile, updateProfile } from '../../services/api'
import { useApp } from '../../context/AppContext'
import styles from './ProfileModal.module.css'

const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'walmart_bag', label: 'Walmart Shopping Bag' },
  { value: 'ikea_bag', label: 'IKEA Shopping Bag' },
  { value: 'coles_bag', label: 'Coles Shopping Bag' },
]

function isValidDate(year, month, day) {
  const d = new Date(year, month - 1, day)
  return (
    d.getFullYear() === year &&
    d.getMonth() === month - 1 &&
    d.getDate() === day
  )
}

export default function ProfileModal({ open, onClose }) {
  const app = useApp()
  const [profile, setProfile] = useState(null)
  const [username, setUsername] = useState('')
  const [gender, setGender] = useState('')
  const [birthday, setBirthday] = useState('')
  const [editMode, setEditMode] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!open) return undefined

    setError('')
    setSuccess('')
    setEditMode(false)
    setLoading(true)
    fetchProfile()
      .then((data) => {
        setProfile(data)
        setUsername(data.username || '')
        setGender(data.gender || '')
        setBirthday(data.birthday || '')
      })
      .catch((err) => setError(err.message || 'Failed to load profile'))
      .finally(() => setLoading(false))

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  const handleSave = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (username.trim().length < 5) {
      setError('Username must be at least 5 characters long')
      return
    }

    if (editMode && birthday) {
      const parts = birthday.split('-')
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10)
        const month = parseInt(parts[1], 10)
        const day = parseInt(parts[2], 10)
        if (!isValidDate(year, month, day)) {
          setError('Invalid birthday date')
          return
        }
      } else {
        setError('Birthday must be YYYY-MM-DD')
        return
      }
    }

    setLoading(true)
    try {
      const payload = {
        username: username.trim(),
        gender: editMode ? gender : (profile?.gender || ''),
        birthday: editMode ? birthday : (profile?.birthday || ''),
      }
      const res = await updateProfile(payload)

      setProfile(res)
      localStorage.setItem('username', res.username)
      if (typeof app.updateUserInfo === 'function') {
        app.updateUserInfo(res.username, 'auto')
      } else if (typeof app.login === 'function') {
        const token = localStorage.getItem('accesstoken')
        app.login(token, res.username)
      }

      setSuccess('Profile updated successfully!')
      setEditMode(false)
    } catch (err) {
      setError(err.message || 'Failed to update profile')
    } finally {
      setLoading(false)
    }
  }

  const handleCancelEdit = () => {
    if (profile) {
      setGender(profile.gender || '')
      setBirthday(profile.birthday || '')
    }
    setEditMode(false)
    setError('')
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Not set'
    const parts = dateStr.split('-')
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`
    return dateStr
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={styles.overlay}
          onClick={onClose}
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.section
            className={styles.modal}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-modal-title"
            initial={{ opacity: 0, scale: 0.93, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <div className={styles.header}>
              <h3 id="profile-modal-title" className={styles.title}>Personal Center</h3>
              <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close">
                ×
              </button>
            </div>

            {error && <div className={`${styles.alert} ${styles.error}`}>{error}</div>}
            {success && <div className={`${styles.alert} ${styles.success}`}>{success}</div>}

        {loading && !profile ? (
          <p className={styles.loading}>Loading profile...</p>
        ) : (
          <form onSubmit={handleSave} className={styles.form}>
            <div className={styles.field}>
              <label htmlFor="profile-email">Email Address (Read-only)</label>
              <input
                id="profile-email"
                type="email"
                value={profile?.email || ''}
                disabled
                className={styles.readOnlyInput}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="profile-username">Username</label>
              <input
                id="profile-username"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                minLength={5}
                required
              />
              <small>* Must be at least 5 characters long.</small>
            </div>

            {!editMode ? (
              <>
                <div className={styles.twoColumn}>
                  <div className={styles.readField}>
                    <span className={styles.readLabel}>Gender</span>
                    <p>{GENDER_OPTIONS.find((option) => option.value === gender)?.label || 'Not set'}</p>
                  </div>
                  <div className={styles.readField}>
                    <span className={styles.readLabel}>Birthday</span>
                    <p>{formatDate(birthday)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditMode(true)}
                  className={styles.editBtn}
                >
                  ✏️ Edit Gender / Birthday
                </button>
              </>
            ) : (
              <>
                <div className={styles.twoColumn}>
                  <div className={styles.field}>
                    <label htmlFor="profile-gender">Gender</label>
                    <select
                      id="profile-gender"
                      value={gender}
                      onChange={(event) => setGender(event.target.value)}
                    >
                      {GENDER_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="profile-birthday">Birthday</label>
                    <input
                      id="profile-birthday"
                      type="date"
                      value={birthday}
                      onChange={(event) => setBirthday(event.target.value)}
                      max={new Date().toISOString().split('T')[0]}
                    />
                  </div>
                </div>
                <div className={styles.editActions}>
                  <button type="button" onClick={handleCancelEdit} className={styles.secondaryBtn}>
                    Cancel
                  </button>
                </div>
              </>
            )}

            <div className={styles.footerActions}>
              <button type="button" onClick={onClose} className={styles.secondaryBtn}>
                Close
              </button>
              <button type="submit" disabled={loading} className={styles.primaryBtn}>
                {loading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
