import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AppContext } from '../../context/AppContext'
import AppShell from './AppShell'

function renderShell(contextOverrides = {}, props = {}) {
  const context = {
    username: 'student',
    logout: vi.fn(),
    openProfileModal: vi.fn(),
    theme: 'dark',
    toggleTheme: vi.fn(),
    ...contextOverrides,
  }
  const shellProps = {
    activeTab: 'home',
    onTabChange: vi.fn(),
    reportAvailable: false,
    ...props,
  }

  render(
    <AppContext.Provider value={context}>
      <AppShell {...shellProps}>Content</AppShell>
    </AppContext.Provider>,
  )

  return { context, shellProps }
}

describe('AppShell mobile account menu', () => {
  it('exposes profile, theme, and logout actions from the mobile navigation', async () => {
    const user = userEvent.setup()
    const { context } = renderShell()

    await user.click(screen.getByRole('button', { name: 'Account' }))

    const accountMenu = screen.getByRole('dialog', { name: 'Account menu' })
    expect(accountMenu).toBeInTheDocument()
    expect(within(accountMenu).getByText('student')).toBeInTheDocument()

    await user.click(within(accountMenu).getByRole('button', { name: /Light mode/i }))
    expect(context.toggleTheme).toHaveBeenCalledOnce()

    await user.click(within(accountMenu).getByRole('button', { name: /User centre/i }))
    expect(context.openProfileModal).toHaveBeenCalledOnce()
  })

  it('logs out from the mobile account menu', async () => {
    const user = userEvent.setup()
    const { context } = renderShell()

    await user.click(screen.getByRole('button', { name: 'Account' }))
    const accountMenu = screen.getByRole('dialog', { name: 'Account menu' })
    await user.click(within(accountMenu).getByRole('button', { name: /^Logout/i }))

    expect(context.logout).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog', { name: 'Account menu' })).not.toBeInTheDocument()
  })

  it('closes the account menu with Escape', async () => {
    const user = userEvent.setup()
    renderShell()

    await user.click(screen.getByRole('button', { name: 'Account' }))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: 'Account menu' })).not.toBeInTheDocument()
  })
})
