import { describe, expect, it } from 'vitest'

import { buildCitationReportModel, resolveReportStyle } from './citationReportModel'


describe('citation report model', () => {
  it('prefers an explicit supported style and detects IEEE markers', () => {
    expect(resolveReportStyle({ userStyle: 'harvard', detectedStyle: 'apa' })).toBe('harvard')
    expect(resolveReportStyle({ citations: [{ raw_text: '[1]' }, { raw_text: '[2]' }] })).toBe('ieee')
    expect(resolveReportStyle()).toBe('apa')
  })

  it('groups duplicate APA citations into one reference entry', () => {
    const citations = [
      {
        id: 'cite-1', raw_text: '(Smith, 2021)', title: 'Reliable Research',
        authors: ['Smith'], db_authors: ['Jane Smith'], year: 2021,
        doi: '10.1/example', exists_in_crossref: true, warning_level: 'ok',
      },
      {
        id: 'cite-2', raw_text: 'Smith (2021)', title: 'Reliable Research',
        authors: ['Smith'], db_authors: ['Jane Smith'], year: 2021,
        doi: '10.1/example', exists_in_crossref: true, warning_level: 'ok',
      },
    ]
    const sourceText = 'Smith (2021) reports a result.\n\nReferences\nSmith, J. (2021). Reliable Research. Journal.'

    const model = buildCitationReportModel({ citations, sourceText, userStyle: 'apa' })

    expect(model.referenceEntries).toHaveLength(1)
    expect(model.referenceEntries[0].citationIds).toEqual(['cite-1', 'cite-2'])
    expect(model.storySummary.databaseMatches).toBe(1)
    expect(model.doiValidations[0].url).toBe('https://doi.org/10.1/example')
  })

  it('orders IEEE references numerically and recovers bibliography text', () => {
    const citations = [
      { id: 'two', raw_text: '[2]', year: 2022, warning_level: 'possible_issue' },
      { id: 'one', raw_text: '[1]', year: 2021, warning_level: 'ok' },
    ]
    const sourceText = 'Evidence [1] and more [2].\n\nReferences\n[1] J. Smith. First paper title. Journal.\n[2] A. Jones. Second paper title. Journal.'

    const model = buildCitationReportModel({ citations, sourceText, detectedStyle: 'ieee' })

    expect(model.referenceEntries.map((reference) => reference.refNumber)).toEqual([1, 2])
    expect(model.referenceEntries[0].raw).toContain('First paper title')
    expect(model.inTextCitations).toHaveLength(2)
  })

  it('keeps same-author same-year APA works as separate reference entries', () => {
    const citations = [
      {
        id: 'a', raw_text: 'Smith, J. (2021). Cats are great. Journal A.',
        title: 'Cats are great', authors: ['Smith'], year: 2021, warning_level: 'ok',
      },
      {
        id: 'b', raw_text: 'Smith, J. (2021). Birds are great. Journal B.',
        title: 'Birds are great', authors: ['Smith'], year: 2021, warning_level: 'ok',
      },
      {
        id: 'c', raw_text: '(Smith, 2021)', title: 'Cats are great',
        authors: ['Smith'], year: 2021, warning_level: 'ok',
      },
    ]
    const sourceText =
      'Claim (Smith, 2021).\n\nReferences\n' +
      'Smith, J. (2021). Cats are great. Journal A.\n' +
      'Smith, J. (2021). Birds are great. Journal B.'

    const model = buildCitationReportModel({ citations, sourceText, userStyle: 'apa' })

    expect(model.referenceEntries).toHaveLength(2)
    const titles = model.referenceEntries.map((r) => r.title).sort()
    expect(titles).toEqual(['Birds are great', 'Cats are great'])
    const cats = model.referenceEntries.find((r) => r.title === 'Cats are great')
    expect(cats.citationIds).toEqual(expect.arrayContaining(['a', 'c']))
  })
})
