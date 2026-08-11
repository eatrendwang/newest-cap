import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import CitationsReportSection from './CitationsReportSection'

function makeCitation(overrides = {}) {
  return {
    id: 'citation-1',
    raw_text: '(Smith, 2021)',
    title: 'A Reliable Academic Source',
    authors: ['Smith'],
    year: 2021,
    doi: '10.1000/example',
    warning_level: 'ok',
    exists_in_crossref: true,
    exists_in_semantic_scholar: false,
    ...overrides,
  }
}

describe('CitationsReportSection', () => {
  it('shows an empty state when there are no citations', () => {
    render(<CitationsReportSection citations={[]} selectedCitationId={null} />)

    expect(screen.getByText('No citations match this severity filter.')).toBeInTheDocument()
  })

  it('renders citation bibliographic fields and a working DOI link', () => {
    render(<CitationsReportSection citations={[makeCitation()]} selectedCitationId={null} />)

    expect(screen.getByText('(Smith, 2021)')).toBeInTheDocument()
    expect(screen.getByText('A Reliable Academic Source')).toBeInTheDocument()
    expect(screen.getByText('Smith')).toBeInTheDocument()
    expect(screen.getByText('2021')).toBeInTheDocument()

    const doiLink = screen.getByRole('link', { name: '10.1000/example' })
    expect(doiLink).toHaveAttribute('href', 'https://doi.org/10.1000/example')
  })

  it('shows "No DOI detected" when the citation has no DOI', () => {
    render(<CitationsReportSection citations={[makeCitation({ doi: null })]} selectedCitationId={null} />)

    expect(screen.getByText('No DOI detected')).toBeInTheDocument()
  })

  it.each([
    [{ exists_in_crossref: true, exists_in_semantic_scholar: false }, 'Found in Crossref'],
    [{ exists_in_crossref: false, exists_in_semantic_scholar: true, usedFallback: false }, 'Found in Semantic Scholar'],
    [{ exists_in_crossref: false, exists_in_semantic_scholar: false }, 'Not found in databases'],
  ])('reports the correct database status for %o', (overrides, expectedText) => {
    render(<CitationsReportSection citations={[makeCitation(overrides)]} selectedCitationId={null} />)

    expect(screen.getByText(expectedText)).toBeInTheDocument()
  })

  it('calls onSelectCitation with the citation id when a card is clicked', async () => {
    const user = userEvent.setup()
    const onSelectCitation = vi.fn()
    render(
      <CitationsReportSection
        citations={[makeCitation()]}
        selectedCitationId={null}
        onSelectCitation={onSelectCitation}
      />,
    )

    await user.click(screen.getByText('A Reliable Academic Source'))

    expect(onSelectCitation).toHaveBeenCalledWith('citation-1')
  })

  it('clicking the DOI link does not also trigger card selection', async () => {
    const user = userEvent.setup()
    const onSelectCitation = vi.fn()
    render(
      <CitationsReportSection
        citations={[makeCitation()]}
        selectedCitationId={null}
        onSelectCitation={onSelectCitation}
      />,
    )

    await user.click(screen.getByRole('link', { name: '10.1000/example' }))

    expect(onSelectCitation).not.toHaveBeenCalled()
  })

  it('lists per-citation warning messages when present', () => {
    render(
      <CitationsReportSection
        citations={[makeCitation({ warning_messages: ['Year mismatch with retrieved record.'] })]}
        selectedCitationId={null}
      />,
    )

    expect(screen.getByText('Year mismatch with retrieved record.')).toBeInTheDocument()
  })
})
