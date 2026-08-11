import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import VerificationDetailDrawer from './VerificationDetailDrawer'

const citation = {
  id: 'citation-1',
  raw_text: '(Smith, 2021)',
  title: 'A Reliable Academic Source',
  authors: ['Smith'],
  year: 2021,
  doi: '10.1000/example',
  warning_level: 'ok',
  exists_in_crossref: true,
  exists_in_semantic_scholar: false,
}

const claim = {
  id: 'claim-1',
  text: 'The intervention improved outcomes.',
  sentence: 'The intervention improved outcomes (Smith, 2021).',
  has_citation: true,
  citation_ref: 'citation-1',
  warning_level: 'possible_issue',
  warning_message: 'Read the source directly to confirm.',
}

describe('VerificationDetailDrawer', () => {
  it('renders nothing when there is no claim or citation to show', () => {
    const { container } = render(<VerificationDetailDrawer claim={null} citation={null} onClose={vi.fn()} />)

    expect(container).toBeEmptyDOMElement()
  })

  it('shows claim text, sentence context, and the linked citation', () => {
    render(<VerificationDetailDrawer claim={claim} citation={null} citations={[citation]} onClose={vi.fn()} />)

    expect(screen.getByRole('dialog', { name: 'Verification details' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Claim: The intervention improved outcomes/ })).toBeInTheDocument()
    expect(screen.getByText('The intervention improved outcomes (Smith, 2021).')).toBeInTheDocument()
    expect(screen.getByText('Linked to: (Smith, 2021)')).toBeInTheDocument()
    expect(screen.getByText('Read the source directly to confirm.')).toBeInTheDocument()
  })

  it('shows "No citation linked" when the claim has no citation_ref', () => {
    render(
      <VerificationDetailDrawer
        claim={{ ...claim, citation_ref: null, warning_message: null }}
        citation={null}
        citations={[citation]}
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByText('No citation linked to this claim.')).toBeInTheDocument()
  })

  it('shows citation bibliographic details and a working DOI link', () => {
    render(<VerificationDetailDrawer claim={null} citation={citation} onClose={vi.fn()} />)

    expect(screen.getByText('A Reliable Academic Source')).toBeInTheDocument()

    const bioHeading = screen.getByText('Bibliographic details')
    const bioBlock = bioHeading.parentElement.querySelector('p')
    expect(bioBlock).toHaveTextContent('Smith')
    expect(bioBlock).toHaveTextContent('2021')

    const doiLink = screen.getByRole('link', { name: /10\.1000\/example/ })
    expect(doiLink).toHaveAttribute('href', 'https://doi.org/10.1000/example')
  })

  it('shows "No DOI detected" when the citation has none', () => {
    render(
      <VerificationDetailDrawer claim={null} citation={{ ...citation, doi: null }} onClose={vi.fn()} />,
    )

    expect(screen.getByText('No DOI detected in this citation.')).toBeInTheDocument()
  })

  it('calls onClose when the close button is clicked', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<VerificationDetailDrawer claim={claim} citation={null} citations={[]} onClose={onClose} />)

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when the Escape key is pressed', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<VerificationDetailDrawer claim={claim} citation={null} citations={[]} onClose={onClose} />)

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when the backdrop is clicked', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const { container } = render(
      <VerificationDetailDrawer claim={claim} citation={null} citations={[]} onClose={onClose} />,
    )

    await user.click(container.querySelector('[aria-hidden="true"]'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
