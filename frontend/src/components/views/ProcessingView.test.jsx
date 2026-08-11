import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import ProcessingView from './ProcessingView'

describe('ProcessingView', () => {
  it('renders citation and claim sections when partial data arrives', () => {
    render(
      <ProcessingView
        documentName="Draft.txt"
        streamPhase="claims_ready"
        partialCitations={[{ id: 'c1', raw_text: 'Smith 2020', warning_level: 'ok' }]}
        verifiedCitations={[{ id: 'c1', raw_text: 'Smith 2020', warning_level: 'ok' }]}
        partialClaims={[{ id: 'cl1', text: 'Earth is round', warning_level: 'ok', has_citation: true }]}
        partialWarnings={[]}
        progressPercent={80}
      />,
    )

    expect(screen.getByText('Draft.txt')).toBeInTheDocument()
    expect(screen.getByText('Citations · 1')).toBeInTheDocument()
    expect(screen.getByText('Claims · 1')).toBeInTheDocument()
  })

  it('offers retry and cancel actions in the error state', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const onCancel = vi.fn()
    render(<ProcessingView isError onRetry={onRetry} onCancel={onCancel} />)

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await user.click(screen.getByRole('button', { name: /Cancel and return/ }))

    expect(onRetry).toHaveBeenCalledOnce()
    expect(onCancel).toHaveBeenCalledOnce()
  })
})
