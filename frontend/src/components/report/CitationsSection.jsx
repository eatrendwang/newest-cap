import { useEffect, useRef } from 'react'
import StatusBadge from '../ui/StatusBadge'
import { getWarningMeta } from '../../constants/warningLevels'
import shared from './reportShared.module.css'

/** ALMOND-11 — Detect in-text citations */
export default function CitationsSection({
  citations,
  onSelectReference,
  onSelectCitation,
  selectedCitationId,
  compact = false,
  embedded = false,
}) {
  const selectedRef = useRef(null)

  useEffect(() => {
    if (selectedCitationId && selectedRef.current) {
      selectedRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [selectedCitationId, citations])

  let content

  if (citations.length === 0) {
    content = (
      <div
        style={{
          textAlign: 'center',
          padding: '48px 24px',
          backgroundColor: 'rgba(15, 23, 42, 0.5)',
          borderRadius: '12px',
          border: '1px dashed #334155',
          margin: '16px 0',
        }}
      >
        <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>📌</div>
        <p style={{ margin: '0 0 6px 0', fontWeight: '600', color: '#f8fafc', fontSize: '1rem' }}>
          No In-Text Citations Match
        </p>
        <p style={{ margin: 0, fontSize: '0.875rem', color: '#94a3b8', lineHeight: '1.5' }}>
          No in-text citations match the selected severity filter or were found in this text.
          <br />
          Try selecting &ldquo;All&rdquo; or ensuring your draft includes parenthetical or narrative citations.
        </p>
      </div>
    )
  } else if (compact) {
    content = (
      <div className={shared.cardList}>
        {citations.map((item) => {
          const isSelected = selectedCitationId === item.id
          const meta = getWarningMeta(item.warningLevel || item.warning_level)
          return (
            <article
              key={item.id}
              ref={isSelected ? selectedRef : null}
              className={`${shared.compactCard} ${isSelected ? shared.compactCardSelected : ''}`}
              onClick={() => onSelectCitation?.(item.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSelectCitation?.(item.id)
              }}
              role="button"
              tabIndex={0}
            >
              <div className={shared.compactCardTop}>
                <span className={shared.citationText}>{item.raw}</span>
                <StatusBadge variant={meta.badge}>{meta.label}</StatusBadge>
              </div>
              <p className={shared.compactMeta}>
                {item.style} · <span className={shared.mono}>{item.location}</span>
                {item.usedFallback && <> · Semantic Scholar fallback</>}
              </p>
              {item.sentence !== '—' && <p className={shared.sentence}>{item.sentence}</p>}
              {item.linkedReferenceId && (
                <button
                  type="button"
                  className={shared.linkBtn}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectReference?.(item.linkedReferenceId)
                  }}
                >
                  View reference →
                </button>
              )}
            </article>
          )
        })}
      </div>
    )
  } else {
    content = (
      <div className={shared.tableWrap}>
        <table className={shared.table}>
          <thead>
            <tr>
              <th>Citation</th>
              <th>Location</th>
              <th>Format</th>
              <th>Linked reference</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {citations.map((item) => {
              const meta = getWarningMeta(item.warningLevel || item.warning_level)
              return (
                <tr key={item.id}>
                  <td>
                    <span className={shared.citationText}>{item.raw}</span>
                    <p className={shared.sentence}>{item.sentence}</p>
                  </td>
                  <td className={shared.mono}>{item.location}</td>
                  <td>{item.style}</td>
                  <td>
                    {item.linkedReferenceId ? (
                      <button
                        type="button"
                        className={shared.linkBtn}
                        onClick={() => onSelectReference?.(item.linkedReferenceId)}
                      >
                        View reference →
                      </button>
                    ) : (
                      <span className={shared.mono}>—</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge variant={meta.badge}>{meta.label}</StatusBadge>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  if (embedded) return content

  return (
    <section className={shared.section} aria-labelledby="citations-heading">
      <div className={shared.header}>
        <div className={shared.titleRow}>
          <h3 id="citations-heading" className={shared.title}>
            In-Text Citations Detected
          </h3>
          <StatusBadge variant="info">{citations.length} found</StatusBadge>
        </div>
        {!compact && (
          <p className={shared.description}>
            Citations identified within the body of your document, including author–date references and
            page numbers. Each entry links to a bibliography item when a match is found.
          </p>
        )}
      </div>
      {content}
    </section>
  )
}