/**
 * Export Verification Report (H19AALMOND-27).
 * Supports JSON, standalone HTML, and PDF (print-to-PDF via embedded script).
 */

function safeName(value) {
  return String(value || 'report')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function stampAndName(analysis, ext) {
  const session = safeName(analysis?.sessionId || 'session')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return `almond-report-${session}-${stamp}.${ext}`
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function buildExportPayload(analysis) {
  return {
    format: 'almond-verification-report',
    version: 2,
    exportedAt: new Date().toISOString(),
    verifiedAt: analysis?.verifiedAt ?? null,
    sessionId: analysis?.sessionId ?? null,
    documentName: analysis?.documentName ?? null,
    summary: analysis?.summary ?? '',
    stats: analysis?.stats ?? {},
    issueCount: analysis?.issueCount ?? null,
    warnings: analysis?.warnings ?? [],
    guidance: analysis?.guidance ?? [],
    claims: analysis?.claims ?? [],
    citations: analysis?.citations ?? [],
    inTextCitations: analysis?.inTextCitations ?? [],
    referenceEntries: analysis?.referenceEntries ?? [],
    sourceText: analysis?.sourceText ?? '',
    detectedStyle: analysis?.detectedStyle ?? null,
    styleWarning: analysis?.styleWarning ?? null,
  }
}

export function exportReportAsJson(analysis) {
  const payload = buildExportPayload(analysis)
  const filename = stampAndName(analysis, 'json')
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  })
  triggerDownload(blob, filename)
  return { filename, format: 'json' }
}

// ─── HTML helpers ────────────────────────────────────────────────────────────

const LEVEL_LABEL = {
  needs_checking: 'Needs checking',
  possible_issue: 'Possible issue',
  ok: 'OK',
}

const LEVEL_CLASS = {
  needs_checking: 'badge-red',
  possible_issue: 'badge-yellow',
  ok: 'badge-green',
}

function badge(level) {
  const label = LEVEL_LABEL[level] || escapeHtml(level || 'ok')
  const cls = LEVEL_CLASS[level] || 'badge-green'
  return `<span class="badge ${cls}">${label}</span>`
}

function renderEmpty(msg) {
  return `<p class="empty">${escapeHtml(msg)}</p>`
}

function renderClaimsSection(claims) {
  if (!claims?.length) return renderEmpty('No claims recorded.')
  const items = claims.map((c, i) => {
    const level = c.warning_level || c.warningLevel || 'ok'
    const warningMsg = c.warning_message || c.warningMessage || ''
    const location = c.locationLabel || c.location_label || ''
    const sentence = c.sentence || ''
    return `<li class="card">
      <div class="card-header">
        <span class="card-num">Claim ${i + 1}</span>
        ${badge(level)}
        ${location ? `<span class="muted small">${escapeHtml(location)}</span>` : ''}
      </div>
      ${sentence ? `<p class="claim-sentence">&ldquo;${escapeHtml(sentence)}&rdquo;</p>` : `<p class="claim-sentence">&ldquo;${escapeHtml(c.text || '')}&rdquo;</p>`}
      ${warningMsg ? `<p class="warning-msg">${escapeHtml(warningMsg)}</p>` : ''}
    </li>`
  })
  return `<ol class="card-list">${items.join('')}</ol>`
}

function renderInTextCitationsSection(inText) {
  if (!inText?.length) return renderEmpty('No in-text citations recorded.')
  const items = inText.map((c) => {
    const level = c.warningLevel || 'ok'
    const msgs = Array.isArray(c.warningMessages) ? c.warningMessages : []
    return `<li class="card">
      <div class="card-header">
        <strong>${escapeHtml(c.raw || c.id || 'Citation')}</strong>
        ${badge(level)}
      </div>
      ${c.sentence && c.sentence !== '—' ? `<p class="muted small">Context: ${escapeHtml(c.sentence)}</p>` : ''}
      ${msgs.length ? `<p class="warning-msg">${escapeHtml(msgs.join('; '))}</p>` : ''}
    </li>`
  })
  return `<ol class="card-list">${items.join('')}</ol>`
}

function renderReferenceEntriesSection(refs) {
  if (!refs?.length) return renderEmpty('No reference entries recorded.')
  const items = refs.map((r) => {
    const level = r.warningLevel || 'ok'
    const msgs = Array.isArray(r.warningMessages) ? r.warningMessages : []
    const sourceNote = r.sourceUsed && r.sourceUsed !== 'not_found'
      ? `Found in ${escapeHtml(r.sourceUsed === 'crossref' ? 'Crossref' : r.sourceUsed === 'semantic_scholar' ? 'Semantic Scholar' : r.sourceUsed)}${r.usedFallback ? ' (fallback)' : ''}`
      : r.sourceUsed === 'not_found' ? 'Not found in databases' : ''
    return `<li class="card">
      <div class="card-header">
        <strong>${escapeHtml(r.label || r.id || 'Reference')}</strong>
        ${badge(level)}
      </div>
      <p class="ref-raw">${escapeHtml(r.raw || '')}</p>
      ${r.title && r.title !== '—' ? `<p class="muted small">Title: ${escapeHtml(r.title)}</p>` : ''}
      ${r.authors && r.authors !== '—' ? `<p class="muted small">Authors: ${escapeHtml(r.authors)}</p>` : ''}
      ${r.year && r.year !== '—' ? `<p class="muted small">Year: ${escapeHtml(String(r.year))}</p>` : ''}
      ${sourceNote ? `<p class="muted small">${sourceNote}</p>` : ''}
      ${msgs.length ? `<p class="warning-msg">${escapeHtml(msgs.join('; '))}</p>` : ''}
      ${r.parseWarning ? `<p class="warning-msg">${escapeHtml(r.parseWarning)}</p>` : ''}
    </li>`
  })
  return `<ol class="card-list">${items.join('')}</ol>`
}

function renderWarningsSection(warnings) {
  if (!warnings?.length) return renderEmpty('No warnings.')
  const items = warnings.map((w) => {
    const level = w.level || 'possible_issue'
    return `<li class="card">
      <div class="card-header">
        <strong>${escapeHtml((w.type || 'warning').replace(/_/g, ' '))}</strong>
        ${badge(level)}
      </div>
      <p>${escapeHtml(w.message || '')}</p>
      ${w.location ? `<p class="muted small">${escapeHtml(w.location)}</p>` : ''}
    </li>`
  })
  return `<ul class="card-list">${items.join('')}</ul>`
}

function renderGuidanceSection(guidance) {
  if (!guidance?.length) return renderEmpty('No guidance available.')
  return `<ol class="plain-list">${guidance.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>`
}

function renderSourceTextSection(sourceText) {
  if (!sourceText?.trim()) return renderEmpty('Original text not available.')
  const escaped = escapeHtml(sourceText)
  const paragraphs = escaped
    .split(/\n\n+/)
    .filter((p) => p.trim())
    .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
    .join('')
  return `<div class="source-body">${paragraphs || `<p>${escaped}</p>`}</div>`
}

export function buildExportHtml(analysis, { printOnLoad = false } = {}) {
  const payload = buildExportPayload(analysis)
  const verified = payload.verifiedAt
    ? new Date(payload.verifiedAt).toLocaleString()
    : '—'
  const exported = new Date(payload.exportedAt).toLocaleString()
  const stats = payload.stats || {}

  const printScript = printOnLoad
    ? `<script>window.addEventListener('load', function() { window.focus(); window.print(); });<\/script>`
    : ''

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Verification Report — ${escapeHtml(payload.documentName)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { font-family: Georgia, "Times New Roman", serif; max-width: 780px; margin: 36px auto; padding: 0 24px; color: #0f172a; line-height: 1.6; font-size: 15px; }
    h1 { font-size: 1.6rem; margin-bottom: 0.2rem; }
    h2 { font-size: 1.1rem; margin-top: 2rem; padding-bottom: 0.4rem; border-bottom: 2px solid #e2e8f0; letter-spacing: 0.03em; text-transform: uppercase; color: #334155; }
    .meta { color: #64748b; font-size: 0.88rem; margin-bottom: 1.5rem; }
    .summary-box { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px 16px; border-radius: 8px; margin-bottom: 1rem; }
    .stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; margin: 1rem 0; }
    .stat { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .stat b { display: block; font-size: 1.4rem; color: #1e40af; }
    .stat small { color: #64748b; font-size: 0.8rem; }
    .card-list { list-style: none; padding: 0; margin: 0.5rem 0; }
    .plain-list { padding-left: 1.4rem; }
    .plain-list li { margin: 0.5rem 0; }
    .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin: 8px 0; background: #fff; page-break-inside: avoid; }
    .card-header { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
    .card-num { font-weight: 600; color: #334155; }
    .badge { display: inline-block; font-size: 0.72rem; font-weight: 700; padding: 2px 7px; border-radius: 999px; font-family: system-ui, sans-serif; }
    .badge-red { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
    .badge-yellow { background: #fefce8; color: #854d0e; border: 1px solid #fde047; }
    .badge-green { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }
    .claim-sentence { font-style: italic; color: #334155; margin: 4px 0; }
    .ref-raw { font-family: "Courier New", monospace; font-size: 0.82rem; color: #475569; background: #f1f5f9; padding: 6px 8px; border-radius: 4px; margin: 4px 0; word-break: break-word; }
    .warning-msg { color: #92400e; font-size: 0.85rem; margin: 4px 0; }
    .muted { color: #64748b; }
    .small { font-size: 0.82rem; }
    .empty { color: #94a3b8; font-style: italic; }
    .source-body { font-size: 0.9rem; line-height: 1.7; color: #1e293b; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px 20px; max-height: 500px; overflow-y: auto; }
    .source-body p { margin: 0 0 0.75em; }
    footer { margin-top: 2.5rem; padding-top: 1rem; border-top: 1px solid #e2e8f0; font-size: 0.82rem; color: #94a3b8; }
    @media print {
      body { margin: 0; padding: 16px; max-width: 100%; font-size: 12px; }
      .source-body { max-height: none; overflow: visible; }
      h2 { page-break-after: avoid; }
    }
  </style>
  ${printScript}
</head>
<body>
  <h1>AI Source Verification Report</h1>
  <p class="meta">
    <strong>Document:</strong> ${escapeHtml(payload.documentName)}<br/>
    <strong>Verified:</strong> ${escapeHtml(verified)} &nbsp;·&nbsp; <strong>Exported:</strong> ${escapeHtml(exported)}<br/>
    <strong>Session:</strong> ${escapeHtml(payload.sessionId)}
    ${payload.detectedStyle ? `<br/><strong>Citation style:</strong> ${escapeHtml(payload.detectedStyle)}` : ''}
    ${payload.styleWarning ? `<br/><span style="color:#b45309">${escapeHtml(payload.styleWarning)}</span>` : ''}
  </p>

  <h2>Summary</h2>
  <p class="summary-box">${escapeHtml(payload.summary || 'No summary available.')}</p>
  <div class="stats">
    <div class="stat"><b>${stats.totalClaims ?? payload.claims.length}</b><small>Claims</small></div>
    <div class="stat"><b>${stats.totalCitations ?? payload.citations.length}</b><small>Citations total</small></div>
    <div class="stat"><b>${stats.citationsFlagged ?? '—'}</b><small>Citations flagged</small></div>
    <div class="stat"><b>${payload.issueCount ?? payload.warnings.length}</b><small>Warnings</small></div>
  </div>

  <h2>Warnings</h2>
  ${renderWarningsSection(payload.warnings)}

  <h2>Claims (${payload.claims.length})</h2>
  ${renderClaimsSection(payload.claims)}

  <h2>In-text Citations (${payload.inTextCitations.length})</h2>
  ${renderInTextCitationsSection(payload.inTextCitations)}

  <h2>Reference List Entries (${payload.referenceEntries.length})</h2>
  ${renderReferenceEntriesSection(payload.referenceEntries)}

  <h2>Manual Checking Advice</h2>
  ${renderGuidanceSection(payload.guidance)}

  <h2>Original Document Text</h2>
  ${renderSourceTextSection(payload.sourceText)}

  <footer>
    This report supports learning and responsible academic writing. It is not a plagiarism or misconduct detector.
  </footer>
</body>
</html>`
}

export function exportReportAsHtml(analysis) {
  const html = buildExportHtml(analysis, { printOnLoad: false })
  const filename = stampAndName(analysis, 'html')
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  triggerDownload(blob, filename)
  return { filename, format: 'html' }
}

/** Opens a new tab with the report pre-loaded and triggers print dialog immediately. */
export function exportReportAsPdf(analysis) {
  const html = buildExportHtml(analysis, { printOnLoad: true })
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const win = window.open(url, '_blank', 'noopener,noreferrer')
  if (!win) {
    URL.revokeObjectURL(url)
    throw new Error('Pop-up blocked. Allow pop-ups for this site, or use Export HTML then Print → Save as PDF.')
  }
  // Revoke the blob URL after enough time for the tab to have loaded it.
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return { filename: stampAndName(analysis, 'pdf'), format: 'pdf' }
}
