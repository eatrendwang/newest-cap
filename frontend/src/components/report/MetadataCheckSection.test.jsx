import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import MetadataCheckSection from './MetadataCheckSection'

function makeCheck(overrides = {}) {
  return {
    referenceId: 'ref-1',
    label: '[1] Smith (2021)',
    notFound: false,
    usedFallback: false,
    rows: [
      { field: 'Title', yours: 'A Reliable Source', retrieved: 'A Reliable Source', status: 'match' },
      { field: 'Year', yours: '2021', retrieved: '2021', status: 'match' },
    ],
    ...overrides,
  }
}

describe('MetadataCheckSection', () => {
  it('renders a comparison table with retrieved values for each field', () => {
    render(<MetadataCheckSection metadataChecks={[makeCheck()]} selectedReferenceId={null} />)

    expect(screen.getByText('[1] Smith (2021)')).toBeInTheDocument()
    expect(screen.getByText('Found via Crossref')).toBeInTheDocument()
    expect(screen.getByText('Title')).toBeInTheDocument()
    expect(screen.getByText('Year')).toBeInTheDocument()
    // Each matching field renders its value in both the "yours" and "retrieved" columns
    expect(screen.getAllByText('A Reliable Source')).toHaveLength(2)
    expect(screen.getAllByText('2021')).toHaveLength(2)
  })

  it('shows the "not found" state instead of a comparison table', () => {
    render(
      <MetadataCheckSection metadataChecks={[makeCheck({ notFound: true, rows: [] })]} selectedReferenceId={null} />,
    )

    expect(screen.getByText('No record in any database')).toBeInTheDocument()
    expect(screen.getByText(/No metadata record could be found/)).toBeInTheDocument()
  })

  it('shows a fallback notice when Semantic Scholar was used instead of Crossref', () => {
    render(
      <MetadataCheckSection
        metadataChecks={[makeCheck({ usedFallback: true })]}
        selectedReferenceId={null}
      />,
    )

    expect(screen.getByText('Found via Semantic Scholar (fallback)')).toBeInTheDocument()
    expect(screen.getByText(/Primary lookup \(Crossref\) returned no match/)).toBeInTheDocument()
  })

  it('truncates rows to 3 in compact mode and offers a link to see the rest', () => {
    const check = makeCheck({
      rows: [
        { field: 'Title', yours: 'A', retrieved: 'A', status: 'match' },
        { field: 'Year', yours: 'B', retrieved: 'B', status: 'match' },
        { field: 'Authors', yours: 'C', retrieved: 'C', status: 'match' },
        { field: 'DOI', yours: 'D', retrieved: 'D', status: 'missing' },
      ],
    })
    render(<MetadataCheckSection metadataChecks={[check]} selectedReferenceId={null} compact />)

    expect(screen.queryByText('DOI')).not.toBeInTheDocument()
    expect(screen.getByText('View all 4 fields →')).toBeInTheDocument()
  })

  it('calls onSelectReference when "Full comparison" is clicked', async () => {
    const user = userEvent.setup()
    const onSelectReference = vi.fn()
    render(
      <MetadataCheckSection
        metadataChecks={[makeCheck()]}
        selectedReferenceId={null}
        onSelectReference={onSelectReference}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Full comparison →' }))

    expect(onSelectReference).toHaveBeenCalledWith('ref-1')
  })
})
