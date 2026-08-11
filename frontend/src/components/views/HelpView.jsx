import {
  WARNING_LEVEL_LEGEND,
  getWarningDetailCopy,
  getWarningShortCopy,
} from '../../constants/warningLevels'
import styles from './HelpView.module.css'

const STEPS = [
  {
    icon: '1',
    title: 'Paste or upload your text',
    desc: 'Copy your essay or upload a .txt, .pdf, or .docx file, then click Run Verification.',
  },
  {
    icon: '2',
    title: 'Review flagged claims',
    desc: 'The tool highlights claims that appear to lack citations or may not match their cited source.',
  },
  {
    icon: '3',
    title: 'Check flagged references',
    desc: 'References marked as "Needs checking" could not be confirmed in Crossref or Semantic Scholar.',
  },
  {
    icon: '4',
    title: 'Use the verification report',
    desc: 'Filter by severity, export the report, and follow the manual checking steps for each flagged item.',
  },
]

const FAQS = [
  {
    q: 'Does a green "OK" status mean the source is correct?',
    a: 'Not necessarily. For citations it means the reference was located in an academic database with enough metadata. For claims it means citation metadata appears to support the claim. You should still read the source and confirm it supports your writing.',
  },
  {
    q: 'What does "Needs checking" mean for a claim?',
    a: 'Either the claim has no citation nearby, or it has a citation whose title/authors/year do not appear to match what the claim asserts. Manual verification is recommended.',
  },
  {
    q: 'What does "Needs checking" mean for a citation?',
    a: 'The reference could not be found in Crossref or Semantic Scholar. It may not exist, may be mistyped, or may not be indexed — verify it yourself before relying on it.',
  },
  {
    q: 'Can this tool detect AI-generated text?',
    a: 'No. This tool does not detect AI-generated text and is not designed for academic misconduct detection.',
  },
  {
    q: 'How do I find a source using a DOI?',
    a: 'Navigate to https://doi.org/<DOI> in your browser to access the paper directly.',
  },
  {
    q: 'How do I see which citation a claim is linked to?',
    a: 'In the Claims tab, any claim marked "Has citation" shows a "View linked citation →" button. Clicking it jumps to that citation in the In-Text Citations tab and highlights it with a blue border. If the linked source only appears in your reference list (not as an in-text citation), it opens the matching entry in the Reference List instead.',
  },
  {
    q: 'How do I export or revisit a report?',
    a: 'On the Report page, use Export report to download JSON or HTML (or print to PDF). Use the History tab to reopen past reports from the same browser session.',
  },
]

export default function HelpView() {
  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <section className={styles.section}>
          <h2 className={styles.title}>How to Use This Tool</h2>
          <div className={styles.steps}>
            {STEPS.map((s) => (
              <div key={s.icon} className={styles.step}>
                <div className={styles.stepNum}>{s.icon}</div>
                <div>
                  <h3 className={styles.stepTitle}>{s.title}</h3>
                  <p className={styles.stepDesc}>{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="warning-levels-heading">
          <h2 id="warning-levels-heading" className={styles.title}>
            Warning levels explained
          </h2>
          <p className={styles.levelIntro}>
            The report uses three severity levels for both claims and citations. Hover the colour
            legend on the Report page for a short reminder; the details below explain how each
            colour is assigned.
          </p>
          <div className={styles.levelList}>
            {WARNING_LEVEL_LEGEND.map((item) => {
              const detail = getWarningDetailCopy(item.level)
              return (
                <article key={item.level} className={styles.levelCard}>
                  <h3 className={styles.levelTitle}>
                    <span className={`${styles.levelSwatch} ${styles[`swatch_${item.level}`]}`} />
                    {detail.label}
                  </h3>
                  <p className={styles.levelLine}>
                    <strong>Short:</strong> {getWarningShortCopy(item.level, 'claims')} /{' '}
                    {getWarningShortCopy(item.level, 'citations')}
                  </p>
                  <p className={styles.levelLine}>
                    <strong>Claims:</strong> {detail.claims}
                  </p>
                  <p className={styles.levelLine}>
                    <strong>Citations:</strong> {detail.citations}
                  </p>
                </article>
              )
            })}
          </div>
          <p className={styles.levelNote}>
            Claim–citation checks use metadata only (title, authors, year), not a full reading of
            the paper. An internal &quot;cannot determine&quot; result does not create a fourth colour —
            the existing warning level is left unchanged.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.title}>Frequently Asked Questions</h2>
          <div className={styles.faqs}>
            {FAQS.map((faq) => (
              <div key={faq.q} className={styles.faq}>
                <h3 className={styles.faqQ}>{faq.q}</h3>
                <p className={styles.faqA}>{faq.a}</p>
              </div>
            ))}
          </div>
        </section>

        <div className={styles.disclaimer}>
          <strong>Important:</strong> This tool is designed to support your learning and research skills.
          It is not a plagiarism checker, misconduct detector, or replacement for careful reading and
          critical evaluation of sources.
        </div>
      </div>
    </div>
  )
}
