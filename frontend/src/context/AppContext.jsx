import { createContext, useContext, useState, useEffect } from 'react'

export const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [isloggedin, setIsloggedin] = useState(false)
  const [username, setUsername] = useState('')
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('theme') || 'dark'
    // sync immediately so there's no flash before first render
    document.documentElement.setAttribute('data-theme', saved)
    return saved
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('theme', theme)
  }, [theme])

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))

  const logout = () => {
    localStorage.removeItem('accesstoken')
    localStorage.removeItem('username')
    setUsername('')
    setIsloggedin(false)
  }

  const login = (token, currentUsername) => {
    localStorage.setItem('accesstoken', token)
    localStorage.setItem('username', currentUsername)
    setUsername(currentUsername)
    setIsloggedin(true)
  }

  const updateUserInfo = (newUsername) => {
    localStorage.setItem('username', newUsername)
    setUsername(newUsername)
  }

  useEffect(() => {
    const token = localStorage.getItem('accesstoken')
    const savedUsername = localStorage.getItem('username')

    if (token) {
      try {
        const base64Url = token.split('.')[1]
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
        const payload = JSON.parse(window.atob(base64))
        const isExpired = (payload.exp * 1000) < Date.now()

        if (isExpired) {
          logout()
        } else {
          setIsloggedin(true)
          if (savedUsername) {
            setUsername(savedUsername)
          }
        }
      } catch (e) {
        logout()
      }
    }

    const handleAuthExpire = () => logout()
    window.addEventListener('auth-expire', handleAuthExpire)
    return () => {
      window.removeEventListener('auth-expire', handleAuthExpire)
    }
  }, [])

  return (
    <AppContext.Provider value={{ isloggedin, username, login, logout, updateUserInfo, theme, toggleTheme }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider')
  }
  return ctx
}