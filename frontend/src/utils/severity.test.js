import { describe, expect, it } from 'vitest'

import { countBySeverity, filterAndSortBySeverity, getLevelFromItem, normalizeLevel } from './severity'


describe('severity utilities', () => {
  it('normalizes unknown values to ok', () => {
    expect(normalizeLevel('unknown')).toBe('ok')
    expect(getLevelFromItem({ warning_level: 'needs_checking' })).toBe('needs_checking')
    expect(getLevelFromItem({ needsChecking: true })).toBe('needs_checking')
  })

  it('filters and orders issues from most to least severe', () => {
    const items = [
      { id: 'ok', level: 'ok' },
      { id: 'critical', level: 'needs_checking' },
      { id: 'possible', level: 'possible_issue' },
    ]

    expect(filterAndSortBySeverity(items).map((item) => item.id)).toEqual([
      'critical',
      'possible',
      'ok',
    ])
    expect(filterAndSortBySeverity(items, 'possible_issue')).toEqual([items[2]])
  })

  it('counts each warning level', () => {
    expect(countBySeverity([
      { level: 'ok' },
      { level: 'possible_issue' },
      { level: 'needs_checking' },
    ])).toEqual({ all: 3, needs_checking: 1, possible_issue: 1, ok: 1 })
  })
})
