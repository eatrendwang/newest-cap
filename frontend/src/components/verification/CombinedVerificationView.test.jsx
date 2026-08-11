import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import CombinedVerificationView from './CombinedVerificationView'


const analysis = {
  documentName: 'Academic Draft',
  sourceText: 'The intervention improved outcomes (Smith, 2021).',
  annotatedText: '<mark class="doc-hl doc-hl--claim" data-kind="claim" data-id="claim-1">The intervention improved outcomes</mark> (Smith, 2021).',
  summary: 'One item needs attention.',
  detectedStyle: 'apa',
  reportStyle: 'apa',
  uploadMeta: { wordCount: 6 },
  claims: [{
    id: 'claim-1',
    text: 'The intervention improved outcomes',
    sentence: 'The intervention improved outcomes (Smith, 2021).',
    has_citation: true,
    citation_ref: 'citation-1',
    warning_level: 'possible_issue',
    warning_message: 'Read the source directly.',
  }],
  citations: [{
    id: 'citation-1',
    raw_text: '(Smith, 2021)',
    title: 'Reliable Research',
    warning_level: 'ok',
  }],
  inTextCitations: [{
    id: 'citation-1',
    raw: '(Smith, 2021)',
    sentence: 'The intervention improved outcomes (Smith, 2021).',
    location: 'char 35',
    style: 'APA',
    linkedReferenceId: 'citation-1',
    warningLevel: 'ok',
  }],
  referenceEntries: [{
    id: 'citation-1',
    label: '[1] Smith (2021)',
    raw: 'Smith, J. (2021). Reliable Research.',
    title: 'Reliable Research',
    authors: 'Smith',
    year: 2021,
    warningLevel: 'ok',
    citationIds: ['citation-1'],
  }],
  metadataChecks: [{
    referenceId: 'citation-1',
    label: '[1] Smith (2021)',
    notFound: false,
    usedFallback: false,
    rows: [{ field: 'Title', yours: 'Reliable Research', retrieved: 'Reliable Research', status: 'match' }],
  }],
  doiValidations: [{
    referenceId: 'citation-1',
    label: '[1] Smith (2021)',
    status: 'missing',
    yourDoi: null,
    message: 'No DOI detected.',
  }],
  storySummary: { inTextCitations: 1, referenceEntries: 1, databaseMatches: 1, doiMissing: 1 },
  warnings: [],
  guidance: [],
}


describe('CombinedVerificationView', () => {
  it('renders the annotated document and navigates all report tabs', async () => {
    const user = userEvent.setup()
    render(<CombinedVerificationView analysis={analysis} />)

    expect(screen.getByText('Academic Draft')).toBeInTheDocument()
    expect(screen.getByText('One item needs attention.')).toBeInTheDocument()
    expect(screen.getByText('Read the source directly.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /In-Text Citations/ }))
    expect(await screen.findByText('(Smith, 2021)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Reference List/ }))
    expect(await screen.findByText('Reliable Research')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Open details for/ }))
    expect(screen.getByText('No DOI detected.')).toBeInTheDocument()
  })

  it('filters report content by severity', async () => {
    const user = userEvent.setup()
    render(<CombinedVerificationView analysis={analysis} />)

    const filters = screen.getByRole('group', { name: 'Filter by warning level' })
    await user.click(within(filters).getByRole('button', { name: /Possible issue/ }))

    expect(screen.getByText(/Showing 1 of 3/)).toBeInTheDocument()
  })

  it('selects the matching claim in the report when a document highlight is clicked', async () => {
    const user = userEvent.setup()
    render(<CombinedVerificationView analysis={analysis} />)

    await user.click(screen.getByRole('button', { name: /In-Text Citations/ }))
    expect(await screen.findByText('(Smith, 2021)')).toBeInTheDocument()

    await user.click(screen.getByText('The intervention improved outcomes'))

    // Switches back to Claims and shows the selected claim tip
    expect(await screen.findByText('Read the source directly.')).toBeInTheDocument()
    expect(screen.getByText(/No citation linked|Has citation/)).toBeInTheDocument()
  })
})
