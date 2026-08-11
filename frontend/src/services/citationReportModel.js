const REF_HEADER = /^\s*(references?|bibliography|works\s+cited|references?\s+list)\s*:?\s*$/im

/** Styles with dedicated Reference List modelling on the frontend. */
export const REPORT_STYLES = {
  APA: 'apa',
  HARVARD: 'harvard',
  IEEE: 'ieee',
}

function findReferencesSectionStart(text) {
  const m = text?.match(REF_HEADER)
  return m ? m.index : -1
}

/**
 * Resolve which Reference List strategy to use.
 * Prefer an explicit user choice (not auto); otherwise backend detected_style;
 * fall back to a light heuristic on citation shapes.
 */
export function resolveReportStyle({
  userStyle = null,
  detectedStyle = null,
  citations = [],
} = {}) {
  const user = String(userStyle || '').toLowerCase()
  const detected = String(detectedStyle || '').toLowerCase()

  if (user === REPORT_STYLES.APA || user === REPORT_STYLES.HARVARD || user === REPORT_STYLES.IEEE) {
    return user
  }
  if (
    detected === REPORT_STYLES.APA ||
    detected === REPORT_STYLES.HARVARD ||
    detected === REPORT_STYLES.IEEE
  ) {
    return detected
  }

  // Heuristic when style is auto/unknown: numbered markers → IEEE, else APA.
  const ieeeLike = citations.filter((c) => /^\s*\[\d+\]/.test(c?.raw_text || '')).length
  if (citations.length > 0 && ieeeLike / citations.length >= 0.4) {
    return REPORT_STYLES.IEEE
  }
  return REPORT_STYLES.APA
}

function isAuthorDateStyle(style) {
  return style === REPORT_STYLES.APA || style === REPORT_STYLES.HARVARD
}

export function isLikelyInText(raw, bodyText) {
  if (!raw?.trim()) return false
  if (raw.length > 120) return false
  if (bodyText?.includes(raw)) return true
  return (
    raw.length < 80 &&
    (raw.startsWith('(') ||
      raw.startsWith('[') ||
      /\(\d{4}[a-z]?\)/.test(raw) ||
      /\(\d{4}[a-z]?\s*[;,]/.test(raw))
  )
}

/** Compact title fingerprint — keeps same-author-same-year works apart. */
function normalizeTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
}

/** True when raw looks like a bibliography line rather than an in-text marker. */
function isBibliographyRaw(raw) {
  const text = String(raw || '').trim()
  if (text.length < 40) return false
  if (text.startsWith('(') || text.startsWith('[')) return false
  if (!/^[A-Z][a-zA-Zé\-]+,/.test(text)) return false
  return /\(\d{4}[a-z]?\)/.test(text) || /\s\d{4}[a-z]?\./.test(text)
}

/**
 * APA / Harvard: one Reference List row per distinct bibliography work.
 * Prefer DOI; else author+year+title; weak titles use bibliography raw so
 * empty titles do not collapse multiple works. In-text markers with a real
 * title still merge onto the matching bibliography row.
 */
function refKeyAuthorDate(citation) {
  const doi = citation.doi || citation.resolved_metadata?.doi
  if (doi) return `ad:doi:${String(doi).toLowerCase()}`

  const author = (citation.authors?.[0] || '').toLowerCase()
  const year = citation.year || ''
  const titleKey = normalizeTitleKey(citation.title)
  const raw = String(citation.raw_text || '').trim()

  if (titleKey.length >= 8) {
    return `ad:${author}|${year}|${titleKey}`
  }

  if (isBibliographyRaw(raw)) {
    return `ad:raw:${raw.slice(0, 120).toLowerCase()}`
  }

  // In-text / short markers without a strong title: share author|year so
  // (Smith, 2021) and Smith (2021) still group; distinct bib rows are handled above.
  return `ad:${author}|${year}|_inline`
}

function extractIeeeNumber(raw) {
  if (!raw) return null
  const m = String(raw).match(/^\s*\[(\d+)\]/)
  return m ? Number(m[1]) : null
}

/** IEEE: one reference list entry per [N]. */
function refKeyIeee(citation) {
  const num = extractIeeeNumber(citation.raw_text)
  if (num != null) return `ieee:${num}`
  // Fallback when marker missing — keep entries from collapsing together.
  const author = citation.authors?.[0] || ''
  const title = citation.title || ''
  return `ieee-fallback:${author.toLowerCase()}|${citation.year || ''}|${title.toLowerCase()}|${citation.id || ''}`
}

function formatAuthors(authors) {
  if (!authors?.length) return '—'
  return authors.join(', ')
}

function authorsStatus(yours, dbAuthors) {
  if (!dbAuthors?.length) return 'uncertain'
  if (!yours || yours === '—') return 'uncertain'
  const yoursLower = yours.toLowerCase()
  const dbStr = dbAuthors.map((a) => a.toLowerCase()).join(' ')
  const lastName = yoursLower.split(/[\s,.()+&]+/)[0]
  if (lastName.length < 2) return 'uncertain'
  const re = new RegExp(`\\b${lastName}\\b`)
  return re.test(dbStr) ? 'match' : 'mismatch'
}

function buildMetadataCheck(reference, citation) {
  const notFound =
    citation.exists_in_crossref === false && citation.exists_in_semantic_scholar === false
  const usedFallback = citation.exists_in_crossref !== true && citation.exists_in_semantic_scholar === true

  const rows = [
    {
      field: 'Title',
      yours: reference.title === '—' ? '—' : reference.title,
      retrieved: citation.title || '—',
      status: citation.title && reference.title !== '—' ? 'match' : 'missing',
    },
    {
      field: 'Year',
      yours: reference.year === '—' ? '—' : String(reference.year),
      retrieved: citation.year != null ? String(citation.year) : '—',
      status: reference.year !== '—' && citation.year === reference.year ? 'match' : 'uncertain',
    },
    {
      field: 'Authors',
      yours: reference.authors,
      retrieved: formatAuthors(citation.db_authors),
      status: authorsStatus(reference.authors, citation.db_authors),
    },
  ]

  return {
    referenceId: reference.id,
    label: reference.label,
    notFound,
    usedFallback,
    rows,
  }
}

function buildDoiValidation(reference, citation) {
  const suggestedDoi = citation.resolved_metadata?.doi || null
  let status = 'missing'
  if (citation.doi) {
    status = citation.url ? 'resolved' : 'resolvable'
  } else if (suggestedDoi) {
    status = 'resolvable'
  } else if (notFoundInDatabases(citation)) {
    status = 'not_found'
  }

  const doiMessage =
    citation.warning_messages?.find((m) => /doi/i.test(m)) ||
    (citation.doi
      ? 'DOI present in this reference.'
      : suggestedDoi
        ? 'No DOI in this reference, but one was found in the database.'
        : 'No DOI detected in this reference.')

  return {
    referenceId: reference.id,
    label: reference.label,
    status,
    yourDoi: citation.doi || null,
    suggestedDoi,
    message: doiMessage,
    url: citation.url || (citation.doi ? `https://doi.org/${citation.doi}` : suggestedDoi ? `https://doi.org/${suggestedDoi}` : null),
    resolves: null,
  }
}

function notFoundInDatabases(citation) {
  return citation.exists_in_crossref === false && citation.exists_in_semantic_scholar === false
}

/** APA / Harvard: recover bibliography line via author + year. */
function resolveRawEntryAuthorDate(citation, sourceText, refStart) {
  const bodyEnd = refStart >= 0 ? refStart : sourceText.length
  const body = sourceText.slice(0, bodyEnd)
  const refSection = refStart >= 0 ? sourceText.slice(refStart) : ''

  if (!isLikelyInText(citation.raw_text, body)) {
    return citation.raw_text
  }

  const searchName = citation.authors?.[0] || citation.raw_text.split(/[,(]/)[0]?.trim()
  if (refSection && searchName) {
    const line = refSection
      .split('\n')
      .map((l) => l.trim())
      .find(
        (l) =>
          l.length > 20 &&
          l.includes(searchName) &&
          (citation.year == null || l.includes(String(citation.year))),
      )
    if (line) return line
  }

  const parts = [formatAuthors(citation.authors), citation.year, citation.title].filter(
    (p) => p && p !== '—',
  )
  return parts.length ? parts.join('. ') : citation.raw_text
}

/**
 * IEEE: recover full multi-line bibliography block for [N]
 * (from the [N] line up to — but not including — the next [N+1]).
 */
function resolveRawEntryIeee(citation, sourceText, refStart) {
  const refSection = refStart >= 0 ? sourceText.slice(refStart) : sourceText || ''
  const num = extractIeeeNumber(citation.raw_text)

  // Already a long bibliography-like string from the backend.
  if ((!num || citation.raw_text.length > 40) && !/^\s*\[\d+\]\s*$/.test(citation.raw_text || '')) {
    if (citation.raw_text?.length > 40) return citation.raw_text.trim()
  }

  if (num == null || !refSection) {
    return citation.raw_text || '—'
  }

  const lines = refSection.split('\n')
  let start = -1
  const startRe = new RegExp(`^\\s*\\[${num}\\]\\s+`)
  for (let i = 0; i < lines.length; i += 1) {
    if (startRe.test(lines[i])) {
      start = i
      break
    }
  }

  if (start < 0) {
    return citation.raw_text?.trim() || `[${num}]`
  }

  const parts = [lines[start].trim()]
  for (let j = start + 1; j < lines.length; j += 1) {
    if (/^\s*\[\d+\]\s+/.test(lines[j])) break
    if (REF_HEADER.test(lines[j])) break
    const trimmed = lines[j].trim()
    if (trimmed) parts.push(trimmed)
  }
  return parts.join(' ')
}

/** Best-effort title snippet from an IEEE raw bibliography block. */
function inferIeeeTitle(raw) {
  if (!raw || raw.length < 10) return null
  // Strip leading [N]
  let rest = raw.replace(/^\s*\[\d+\]\s*/, '')
  // Drop typical leading initials/author chunk before the first sentence-ish title
  // e.g. "M. Auli, M. Galley, ... Zweig. Joint language ..."
  const afterAuthors = rest.match(/^[^.]*\.\s+(.{10,}?)\.\s/)
  if (afterAuthors) return afterAuthors[1].trim()
  // Fallback: first ~100 chars after [N]
  rest = rest.replace(/\s+/g, ' ').trim()
  return rest.length > 12 ? rest.slice(0, 100) : null
}

function inferIeeeAuthorLabel(citation, raw) {
  if (citation.authors?.[0]) return citation.authors[0]
  const body = (raw || citation.raw_text || '').replace(/^\s*\[\d+\]\s*/, '')
  // "A. B. Smith," or "Nadir Durrani,"
  const initialLast = body.match(/(?:[A-Z]\.\s*)+([A-Z][a-zA-Z\-]+)/)
  if (initialLast) return initialLast[1]
  const fullName = body.match(/^([A-Z][a-zA-Z\-]+)\s+[A-Z]/)
  if (fullName) return fullName[1]
  return null
}

function pickPrimary(group, body) {
  return (
    group.find((c) => !isLikelyInText(c.raw_text, body)) ||
    group.find((c) => (c.raw_text || '').length > 80) ||
    group[0]
  )
}

function buildAuthorDateReferenceEntries(groups, body, sourceText, refStart) {
  let refIndex = 0
  return [...groups.values()].map((group) => {
    refIndex += 1
    const primary = pickPrimary(group, body)
    const authorLabel = primary.authors?.[0] || 'Reference'
    const parseWarning = !primary.title ? 'Could not parse all fields clearly' : null
    const raw = resolveRawEntryAuthorDate(primary, sourceText, refStart)

    return {
      id: primary.id,
      label: `[${refIndex}] ${authorLabel}${primary.year ? ` (${primary.year})` : ''}`,
      raw,
      title: primary.title || '—',
      authors: formatAuthors(primary.authors),
      year: primary.year ?? '—',
      parseWarning,
      citationIds: group.map((c) => c.id),
      sourceCitation: primary,
      warningLevel: primary.warning_level || 'ok',
      warningMessages: primary.warning_messages ?? [],
      sourceUsed: primary.sourceUsed ?? primary.source_used ?? null,
      usedFallback: primary.usedFallback ?? primary.used_fallback ?? false,
      refNumber: null,
    }
  })
}

function buildIeeeReferenceEntries(groups, body, sourceText, refStart) {
  const ordered = [...groups.entries()].sort(([keyA], [keyB]) => {
    const numA = Number(String(keyA).replace(/^ieee:/, ''))
    const numB = Number(String(keyB).replace(/^ieee:/, ''))
    if (Number.isFinite(numA) && Number.isFinite(numB)) return numA - numB
    return String(keyA).localeCompare(String(keyB))
  })

  return ordered.map(([key, group]) => {
    const primary = pickPrimary(group, body)
    const num =
      extractIeeeNumber(primary.raw_text) ??
      (key.startsWith('ieee:') ? Number(key.slice(5)) : null)
    const raw = resolveRawEntryIeee(primary, sourceText, refStart)
    const authorLabel = inferIeeeAuthorLabel(primary, raw)
    const title = primary.title || inferIeeeTitle(raw) || '—'
    const parseWarning =
      !primary.title || !primary.authors?.length || primary.year == null
        ? 'Some IEEE fields were reconstructed from the bibliography text'
        : null

    return {
      id: primary.id,
      label: num != null ? `[${num}]${authorLabel ? ` ${authorLabel}` : ''}` : `[?] ${authorLabel || 'Reference'}`,
      raw,
      title,
      authors: formatAuthors(primary.authors) !== '—' ? formatAuthors(primary.authors) : authorLabel || '—',
      year: primary.year ?? '—',
      parseWarning,
      citationIds: group.map((c) => c.id),
      sourceCitation: primary,
      warningLevel: primary.warning_level || 'ok',
      warningMessages: primary.warning_messages ?? [],
      sourceUsed: primary.sourceUsed ?? primary.source_used ?? null,
      usedFallback: primary.usedFallback ?? primary.used_fallback ?? false,
      refNumber: num,
    }
  })
}

/**
 * Build report view models from backend citations.
 * Reference List grouping/display follows APA, Harvard, or IEEE strategies.
 */
export function buildCitationReportModel({
  citations = [],
  sourceText = '',
  claims = [],
  stats = {},
  userStyle = null,
  detectedStyle = null,
}) {
  const reportStyle = resolveReportStyle({ userStyle, detectedStyle, citations })
  const refStart = findReferencesSectionStart(sourceText)
  const body = refStart >= 0 ? sourceText.slice(0, refStart) : sourceText

  const keyFn = reportStyle === REPORT_STYLES.IEEE ? refKeyIeee : refKeyAuthorDate
  const groups = new Map()
  for (const citation of citations) {
    const key = keyFn(citation)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(citation)
  }

  const referenceEntries = isAuthorDateStyle(reportStyle)
    ? buildAuthorDateReferenceEntries(groups, body, sourceText, refStart)
    : buildIeeeReferenceEntries(groups, body, sourceText, refStart)

  const citationToReference = new Map()
  for (const ref of referenceEntries) {
    for (const cid of ref.citationIds) {
      citationToReference.set(cid, ref.id)
    }
  }

  const styleLabel =
    reportStyle === REPORT_STYLES.IEEE
      ? 'IEEE'
      : reportStyle === REPORT_STYLES.HARVARD
        ? 'Harvard'
        : 'APA'

  const inTextCitations = citations
    .filter((c) => isLikelyInText(c.raw_text, body))
    .map((c) => {
      const pos = body.indexOf(c.raw_text)
      const linkedClaim = claims.find((cl) => cl.citation_ref === c.id)
      return {
        id: c.id,
        raw: c.raw_text,
        sentence: linkedClaim?.sentence || '—',
        location: pos >= 0 ? `char ${pos}` : '—',
        style: styleLabel,
        linkedReferenceId: citationToReference.get(c.id) || null,
        warningLevel: c.warning_level || 'ok',
        needsChecking: c.warning_level === 'needs_checking',
        sourceUsed: c.sourceUsed ?? c.source_used ?? null,
        usedFallback: c.usedFallback ?? c.used_fallback ?? false,
      }
    })

  const metadataChecks = referenceEntries.map((ref) =>
    buildMetadataCheck(ref, ref.sourceCitation),
  )
  const doiValidations = referenceEntries.map((ref) =>
    buildDoiValidation(ref, ref.sourceCitation),
  )

  const databaseMatches = metadataChecks.filter((m) => !m.notFound).length
  const doiMissing = doiValidations.filter((d) => !d.yourDoi).length

  const storySummary = {
    inTextCitations: inTextCitations.length,
    referenceEntries: referenceEntries.length,
    databaseMatches,
    doiMissing,
  }

  const publicReferences = referenceEntries.map(({ sourceCitation: _sc, citationIds, ...rest }) => ({
    ...rest,
    citationIds,
  }))

  return {
    inTextCitations,
    referenceEntries: publicReferences,
    metadataChecks,
    doiValidations,
    storySummary,
    stats,
    reportStyle,
  }
}
