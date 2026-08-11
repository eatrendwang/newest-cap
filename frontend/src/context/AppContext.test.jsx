import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { AppProvider, useApp } from './AppContext'


function makeToken(exp) {
  const payload = window.btoa(JSON.stringify({ exp }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
  return `header.${payload}.signature`
}


function Harness() {
  const { isloggedin, username, login, logout, updateUserInfo } = useApp()
  return (
    <div>
      <span data-testid="state">{isloggedin ? `logged:${username}` : 'logged-out'}</span>
      <button onClick={() => login('token', 'student')}>Log in</button>
      <button onClick={() => updateUserInfo('renamed')}>Rename</button>
      <button onClick={logout}>Log out</button>
    </div>
  )
}


describe('AppContext', () => {
  it('persists login, profile updates, and logout', async () => {
    const user = userEvent.setup()
    render(<AppProvider><Harness /></AppProvider>)

    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(screen.getByTestId('state')).toHaveTextContent('logged:student')
    expect(localStorage.getItem('accesstoken')).toBe('token')

    await user.click(screen.getByRole('button', { name: 'Rename' }))
    expect(screen.getByTestId('state')).toHaveTextContent('logged:renamed')

    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect(screen.getByTestId('state')).toHaveTextContent('logged-out')
  })

  it('restores a non-expired stored token', () => {
    localStorage.setItem('accesstoken', makeToken(Math.floor(Date.now() / 1000) + 3600))
    localStorage.setItem('username', 'restored-user')

    render(<AppProvider><Harness /></AppProvider>)

    expect(screen.getByTestId('state')).toHaveTextContent('logged:restored-user')
  })

  it('removes expired stored credentials', () => {
    localStorage.setItem('accesstoken', makeToken(1))
    localStorage.setItem('username', 'expired-user')

    render(<AppProvider><Harness /></AppProvider>)

    expect(screen.getByTestId('state')).toHaveTextContent('logged-out')
    expect(localStorage.getItem('accesstoken')).toBeNull()
  })
})
