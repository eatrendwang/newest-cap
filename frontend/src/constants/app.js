/**
 * Global input character limit.
 * Set to 300000 temporarily for class testing. Revert to 50000 when done.
 */
export const MAX_CHAR_LIMIT = 300000

/**
 * Report panel layout on the Report tab.
 * - 'two-tab': In-Text Citations + Reference List + Verification Steps (15/16 nested per reference)
 * - 'combined-accordion': previous Warnings / Claims / Citations / Guidance accordion
 *
 * To roll back, set this to 'combined-accordion' or checkout branch backup/report-combined-layout-v1
 */
export const REPORT_LAYOUT = 'two-tab'

/** Supported upload formats — must stay in sync with HomeView ACCEPTED_EXTENSIONS and backend file_parser */
export const UPLOAD_FORMATS = [
  { ext: '.txt', label: '.txt', available: true, story: 'ALMOND-5' },
  { ext: '.docx', label: '.docx', available: true, story: 'ALMOND-6' },
  { ext: '.pdf', label: '.pdf', available: true, story: 'ALMOND-6' },
]

export const NAV_TABS = [
  { id: 'home', label: 'Home' },
  { id: 'report', label: 'Report' },
  { id: 'history', label: 'History' },
  { id: 'help', label: 'Help' },
  { id: 'about', label: 'About' },
]
