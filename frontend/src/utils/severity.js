import { WARNING_LEVELS } from '../constants/warningLevels'

/** Higher number = more severe (sorts first). */
export const SEVERITY_RANK = {
  [WARNING_LEVELS.NEEDS_CHECKING]: 0,
  [WARNING_LEVELS.POSSIBLE_ISSUE]: 1,
  [WARNING_LEVELS.OK]: 2,
}

export function normalizeLevel(level) {
  if (level === WARNING_LEVELS.NEEDS_CHECKING) return WARNING_LEVELS.NEEDS_CHECKING
  if (level === WARNING_LEVELS.POSSIBLE_ISSUE) return WARNING_LEVELS.POSSIBLE_ISSUE
  return WARNING_LEVELS.OK
}

export function getLevelFromItem(item) {
  if (!item) return WARNING_LEVELS.OK
  return normalizeLevel(
    item.warningLevel ??
      item.warning_level ??
      item.level ??
      (item.needsChecking ? WARNING_LEVELS.NEEDS_CHECKING : null),
  )
}

/**
 * Filter then sort by severity (needs_checking → possible_issue → ok).
 * @param {unknown[]} items
 * @param {string} filter  'all' | warning level
 * @param {(item: unknown) => string} [getLevel]
 */
export function filterAndSortBySeverity(items, filter = 'all', getLevel = getLevelFromItem) {
  const list = Array.isArray(items) ? [...items] : []
  const filtered =
    !filter || filter === 'all'
      ? list
      : list.filter((item) => getLevel(item) === filter)

  filtered.sort((a, b) => {
    const ra = SEVERITY_RANK[getLevel(a)] ?? 99
    const rb = SEVERITY_RANK[getLevel(b)] ?? 99
    return ra - rb
  })

  return filtered
}

export function countBySeverity(items, getLevel = getLevelFromItem) {
  const counts = { all: 0, needs_checking: 0, possible_issue: 0, ok: 0 }
  for (const item of items || []) {
    counts.all += 1
    const level = getLevel(item)
    if (counts[level] != null) counts[level] += 1
  }
  return counts
}
