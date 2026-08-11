import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import WarningsSection from './WarningsSection'

const warnings = [
  {
    type: 'missing_citation',
    message: 'This claim has no nearby source.',
    level: 'needs_checking',
    location: 'char 12',
  },
  {
    type: 'weak_match',
    message: 'The citation only partially supports this claim.',
    level: 'possible_issue',
  },
]

describe('WarningsSection', () => {
  it('shows an empty state when there are no warnings', () => {
    render(<WarningsSection warnings={[]} selectedWarningIndex={null} />)

    expect(screen.getByText('No warnings match this severity filter.')).toBeInTheDocument()
  })

  it('renders one card per warning with its type and severity badge', () => {
    render(<WarningsSection warnings={warnings} selectedWarningIndex={null} />)

    expect(screen.getByText('missing citation')).toBeInTheDocument()
    expect(screen.getByText('This claim has no nearby source.')).toBeInTheDocument()
    expect(screen.getByText('char 12')).toBeInTheDocument()
    expect(screen.getByText('Needs checking')).toBeInTheDocument()
    expect(screen.getByText('Possible issue')).toBeInTheDocument()
  })

  it('calls onSelectWarning with the clicked index', async () => {
    const user = userEvent.setup()
    const onSelectWarning = vi.fn()
    render(
      <WarningsSection warnings={warnings} selectedWarningIndex={null} onSelectWarning={onSelectWarning} />,
    )

    await user.click(screen.getByText('This claim has no nearby source.'))

    expect(onSelectWarning).toHaveBeenCalledWith(0)
  })

  it('expands and collapses the What/Why/How steps for a warning', async () => {
    const user = userEvent.setup()
    render(<WarningsSection warnings={warnings} selectedWarningIndex={null} />)

    const [expandBtn] = screen.getAllByRole('button', { name: 'Show checking steps' })
    await user.click(expandBtn)

    expect(screen.getByText('Hide checking steps')).toBeInTheDocument()
    expect(screen.getByText(/no nearby citation/i)).toBeInTheDocument()

    await user.click(screen.getByText('Hide checking steps'))

    expect(screen.queryByText('Hide checking steps')).not.toBeInTheDocument()
  })

  it('falls back to default copy for an unrecognised warning type', async () => {
    const user = userEvent.setup()
    render(
      <WarningsSection
        warnings={[{ type: 'something_new', message: 'Unclassified issue.', level: 'ok' }]}
        selectedWarningIndex={null}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Show checking steps' }))

    expect(screen.getByText('This item was flagged for manual review.')).toBeInTheDocument()
  })

  it('renders without the section chrome when embedded', () => {
    render(<WarningsSection warnings={warnings} selectedWarningIndex={null} embedded />)

    expect(screen.queryByRole('heading', { name: 'Warnings' })).not.toBeInTheDocument()
    expect(screen.getByText('missing citation')).toBeInTheDocument()
  })
})
