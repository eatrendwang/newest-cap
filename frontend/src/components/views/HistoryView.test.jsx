import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import HistoryView from './HistoryView'


function entry(number) {
  return {
    id: `session-${number}`,
    verifiedAt: '2026-08-01T00:00:00Z',
    documentName: `Draft ${number}`,
    issueCount: number,
    summary: `Summary ${number}`,
  }
}


describe('HistoryView', () => {
  it('shows an empty state', () => {
    render(<HistoryView />)
    expect(screen.getByText('No past reports yet')).toBeInTheDocument()
  })

  it('selects entries and marks the active report', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<HistoryView history={[entry(1)]} activeSessionId="session-1" onSelectEntry={onSelect} />)

    expect(screen.getByText('Current')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Draft 1/ }))
    expect(onSelect).toHaveBeenCalledWith(entry(1))
  })

  it('paginates histories longer than five entries', async () => {
    const user = userEvent.setup()
    render(<HistoryView history={Array.from({ length: 7 }, (_, index) => entry(index + 1))} />)

    // With 7 items at 5 per page → 2 pages; page-2 button visible but Draft 6 not yet shown
    expect(screen.getByRole('button', { name: '2' })).toBeInTheDocument()
    expect(screen.queryByText('Draft 6')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByText('Draft 6')).toBeInTheDocument()
  })
})
