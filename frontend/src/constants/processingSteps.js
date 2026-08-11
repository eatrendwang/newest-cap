/**
 * Pipeline steps shown during verification (ProcessingView).
 * Maps to Sprint 1 backend stories: 11, 12, 13, 15, 16.
 */
export const PROCESSING_STEPS = [
  { id: 'ingestion', label: 'Text Ingestion', stories: [] },
  { id: 'splitting', label: 'Sentence Splitting', stories: [] },
  { id: 'claims', label: 'Claim Identification', stories: [] },
  { id: 'citations', label: 'Citation Identification', stories: ['ALMOND-11'] },
  { id: 'references', label: 'Reference Parsing', stories: ['ALMOND-12'] },
  { id: 'metadata', label: 'Metadata Lookup', stories: ['ALMOND-15', 'ALMOND-16'] },
  { id: 'consistency', label: 'Consistency Check', stories: ['ALMOND-13'] },
  { id: 'claim-citation', label: 'Claim-Citation Check', stories: [] },
  { id: 'risk', label: 'Risk Scoring', stories: [] },
  { id: 'report', label: 'Report Generation', stories: [] },
]

/** Mock durations (ms) per step for Sprint 1 UI demo */
export const STEP_DURATIONS_MS = [500, 600, 900, 1000, 1100, 1200, 1000, 1100, 900, 1000]
