import { SAMPLE_DOCUMENT } from '../constants/sampleDocument'

/**
 * Annotated document model — mirrors Figma Make DocumentView (SB-3).
 * Segments: text | claim (yellow) | citation (blue) → referenceId
 */

const FIGMA_DOC = [
  {
    id: 'p1',
    segs: [
      { type: 'text', content: 'In their landmark study, ' },
      { type: 'citation', content: 'Smith and Jones (2021)', referenceId: 'ref-3', warning: 'No matching DOI or metadata record found' },
      { type: 'text', content: ' demonstrated that ' },
      {
        type: 'claim',
        content: 'spaced repetition improves long-term retention by up to 80% compared to massed practice (p. 142)',
        claimNumber: 1,
        referenceId: 'ref-3',
        warning: 'Numerical claim — 80% figure requires direct source verification',
      },
      { type: 'text', content: '. This finding corroborates earlier work by ' },
      { type: 'citation', content: 'Brown et al. (2014)', referenceId: 'ref-1', warning: 'Book metadata verified; edition unspecified' },
      { type: 'text', content: ', who argued that "' },
      {
        type: 'claim',
        content: 'retrieval practice produces more learning than elaborative studying with concept mapping',
        claimNumber: 2,
        referenceId: 'ref-1',
        warning: 'Direct quote — check quotation marks and page number (APA 7th)',
      },
      { type: 'text', content: '" (p. 774).' },
    ],
  },
  {
    id: 'p2',
    segs: [
      { type: 'text', content: 'Furthermore, the cognitive load theory proposed by ' },
      { type: 'citation', content: 'Sweller (1988)', referenceId: 'ref-4', warning: 'Page range should be verified before submission' },
      { type: 'text', content: ' ' },
      {
        type: 'claim',
        content: 'suggests that instructional design should minimise extraneous load to free working-memory capacity for schema formation',
        claimNumber: 3,
        referenceId: 'ref-4',
        warning: 'Attribution may be too narrow — 1988 paper focused on problem-solving',
      },
      { type: 'text', content: '. ' },
      { type: 'citation', content: 'Kirschner, Sweller, and Clark (2006)', referenceId: 'ref-2', warning: 'Missing page number for paraphrase; DOI available' },
      { type: 'text', content: ' extended this framework to critique minimally guided instruction, concluding that direct instruction is more effective for novice learners.' },
    ],
  },
  { id: 'ref-head', isHeading: true, segs: [{ type: 'text', content: 'References' }] },
  {
    id: 'ref1',
    isRef: true,
    segs: [
      { type: 'citation', content: 'Brown, P. C., Roediger, H. L., & McDaniel, M. A. (2014).', referenceId: 'ref-1', warning: 'Book metadata verified; edition unspecified' },
      { type: 'text', content: ' Make it stick: The science of successful learning. Harvard University Press.' },
    ],
  },
  {
    id: 'ref2',
    isRef: true,
    segs: [
      { type: 'citation', content: 'Kirschner, P. A., Sweller, J., & Clark, R. E. (2006).', referenceId: 'ref-2', warning: 'DOI available but not included' },
      { type: 'text', content: ' Why minimal guidance during instruction does not work. Educational Psychologist, 41(2), 75–86.' },
    ],
  },
  {
    id: 'ref3',
    isRef: true,
    segs: [
      { type: 'citation', content: 'Smith, A., & Jones, B. (2021).', referenceId: 'ref-3', warning: 'No matching DOI or metadata record found' },
      { type: 'text', content: ' Spaced practice and memory consolidation in higher education. Journal of Educational Psychology, 113(1), 138–151.' },
    ],
  },
  {
    id: 'ref4',
    isRef: true,
    segs: [
      { type: 'citation', content: 'Sweller, J. (1988).', referenceId: 'ref-4', warning: 'Page range should be verified' },
      { type: 'text', content: ' Cognitive load during problem solving: Effects on learning. Cognitive Science, 12(2), 257–285.' },
    ],
  },
]

/** Use Figma annotations for sample text; plain paragraphs otherwise */
export function buildDocumentParagraphs(text) {
  const normalized = (text || '').trim()
  if (!normalized || normalized === SAMPLE_DOCUMENT.trim()) {
    return FIGMA_DOC
  }

  const blocks = normalized.split(/\n\s*\n/).filter(Boolean)
  const refIndex = blocks.findIndex((b) => /^references\b/i.test(b.trim()))
  const bodyBlocks = refIndex >= 0 ? blocks.slice(0, refIndex) : blocks
  const refBlocks = refIndex >= 0 ? blocks.slice(refIndex + 1) : []

  const paragraphs = bodyBlocks.map((block, i) => ({
    id: `body-${i}`,
    segs: [{ type: 'text', content: block }], 
  }))

  if (refBlocks.length > 0) {
    paragraphs.push({ id: 'ref-head', isHeading: true, segs: [{ type: 'text', content: 'References' }] })
    refBlocks.forEach((block, i) => {
      paragraphs.push({
        id: `ref-auto-${i}`,
        isRef: true,
        segs: [{ type: 'text', content: block }], 
      })
    })
  }

  return paragraphs
}
