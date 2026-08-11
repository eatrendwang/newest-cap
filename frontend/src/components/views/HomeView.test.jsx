import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AppContext } from '../../context/AppContext'
import HomeView from './HomeView'


function renderHome(username = 'admin', onRunVerification = vi.fn()) {
  render(
    <AppContext.Provider value={{ username }}>
      <HomeView onRunVerification={onRunVerification} />
    </AppContext.Provider>,
  )
  return onRunVerification
}


describe('HomeView', () => {
  it('requires text or a file before verification', async () => {
    const user = userEvent.setup()
    const onRun = renderHome()

    await user.click(screen.getByRole('button', { name: 'Run Verification' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Please paste or upload text')
    expect(onRun).not.toHaveBeenCalled()
  })

  it('submits pasted text with selected style and model', async () => {
    const user = userEvent.setup()
    const onRun = renderHome()
    await user.type(screen.getByPlaceholderText('Paste your academic text here...'), 'A factual claim.')

    await user.click(screen.getByRole('button', { name: 'Run Verification' }))

    expect(onRun).toHaveBeenCalledWith(expect.objectContaining({
      text: 'A factual claim.',
      file: null,
      modelProvider: 'deepseek',
    }))
  })

  it('loads the synthetic sample into the text area', async () => {
    const user = userEvent.setup()
    renderHome()

    await user.click(screen.getByRole('button', { name: 'Try a sample document' }))

    expect(screen.getByPlaceholderText('Paste your academic text here...').value.length).toBeGreaterThan(50)
  })
})
