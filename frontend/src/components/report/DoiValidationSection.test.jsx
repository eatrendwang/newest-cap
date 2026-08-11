import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import DoiValidationSection from './DoiValidationSection'

function makeItem(overrides = {}) {
  return {
    referenceId: 'ref-1',
    label: '[1] Smith (2021)',
    status: 'resolved',
    yourDoi: '10.1000/example',
    suggestedDoi: '10.1000/example',
    resolves: true,
    message: 'This DOI resolves to a live publication record.',
    url: 'https://doi.org/10.1000/example',
    ...overrides,
  }
}

describe('DoiValidationSection', () => {
  it('renders the DOI status badge and message for a resolved DOI', () => {
    render(<DoiValidationSection doiValidations={[makeItem()]} selectedReferenceId={null} />)

    expect(screen.getByText('[1] Smith (2021)')).toBeInTheDocument()
    expect(screen.getByText('DOI resolves')).toBeInTheDocument()
    expect(screen.getByText('Resolves ✓')).toBeInTheDocument()
    expect(screen.getByText('This DOI resolves to a live publication record.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open DOI in new tab/ })).toHaveAttribute(
      'href',
      'https://doi.org/10.1000/example',
    )
  })

  it('shows "Not provided" when no DOI was supplied by the author', () => {
    render(
      <DoiValidationSection
        doiValidations={[makeItem({ yourDoi: null, status: 'missing', resolves: null, url: null })]}
        selectedReferenceId={null}
      />,
    )

    expect(screen.getByText('Not provided')).toBeInTheDocument()
    expect(screen.getByText('DOI missing')).toBeInTheDocument()
  })

  it('shows a "does not resolve" indicator for an invalid DOI', () => {
    render(
      <DoiValidationSection
        doiValidations={[makeItem({ status: 'invalid', resolves: false })]}
        selectedReferenceId={null}
      />,
    )

    expect(screen.getByText('DOI invalid')).toBeInTheDocument()
    expect(screen.getByText('Does not resolve')).toBeInTheDocument()
  })

  it('falls back to the "missing" status style for an unrecognised status value', () => {
    render(
      <DoiValidationSection
        doiValidations={[makeItem({ status: 'some_unknown_status' })]}
        selectedReferenceId={null}
      />,
    )

    expect(screen.getByText('DOI missing')).toBeInTheDocument()
  })

  it('calls onSelectReference with the reference id when a card is activated', async () => {
    const user = userEvent.setup()
    const onSelectReference = vi.fn()
    render(
      <DoiValidationSection
        doiValidations={[makeItem()]}
        selectedReferenceId={null}
        onSelectReference={onSelectReference}
      />,
    )

    const card = screen.getByRole('button', { name: /Smith \(2021\)/ })
    await user.click(card)
    expect(onSelectReference).toHaveBeenCalledWith('ref-1')

    card.focus()
    await user.keyboard('{Enter}')
    expect(onSelectReference).toHaveBeenCalledTimes(2)
  })

  it('renders the compact description when compact is set', () => {
    render(<DoiValidationSection doiValidations={[makeItem()]} selectedReferenceId={null} compact />)

    expect(
      screen.getByText('Check whether DOIs in your reference list resolve correctly.'),
    ).toBeInTheDocument()
  })
})
