# AI Source Verification Assistant

A learning support tool that helps students verify academic claims and citations in their writing. It identifies factual claims, checks whether citations exist in scholarly databases (Crossref, Semantic Scholar), and flags mismatches between claims and their cited sources.

> **Disclaimer:** This tool is designed to support learning and research skills. It is not a plagiarism checker, misconduct detector, or replacement for careful reading and critical evaluation of sources.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite, served by nginx |
| Backend | FastAPI (Python 3.12), uvicorn |
| Database | SQLite (persisted via Docker volume) |
| LLM | DeepSeek Chat & OpenAI (with 6-attempt rotation/failover) |
| External APIs | Crossref, Semantic Scholar |
| Deployment | Docker Compose |

---

## How to Run

### Prerequisites

- Docker and Docker Compose installed
- A DeepSeek API key (or any OpenAI-compatible LLM API key)

### 1. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set your API key:

```env
DEEPSEEK_API_KEY=your_api_key_here

# Optional overrides
LLM_BASE_URL=https://api.deepseek.com   # change if using a different LLM provider
LLM_MODEL=deepseek-chat
DB_PATH=/data/sessions.db
LOG_DIR=/data/logs
```

### 2. Start with Docker Compose

```bash
docker compose up --build
```

The frontend will be available at **http://localhost**.

The backend API runs on port 8000 internally (not exposed to host). The frontend nginx proxy forwards `/api` and `/health` requests to the backend.

To run in the background:

```bash
docker compose up --build -d
```

To stop:

```bash
docker compose down
```

### 3. Local development (without Docker)

**Backend:**

```bash
cd backend
pip install -r requirements.txt
cp ../.env.example .env   # add your API key
uvicorn app.main:app --reload --port 8000
```

**Frontend:**

```bash
cd frontend
npm install
npm run dev
```

Frontend dev server runs at **http://localhost:5173** and proxies `/api` and `/health` to `http://localhost:8000`.

### Testing

#### Approach

Both apps are layered specifically to keep business logic testable in isolation:
`routers` (HTTP) → `services` (business logic) → `repositories`/`external` (persistence and
third‑party APIs) on the backend, and `components` → `hooks`/`context` → `services` on the
frontend. This means most tests exercise a single layer with its neighbours mocked, rather
than needing the whole stack running.

The suite includes **unit tests** for individual functions and components, along with 
**integration tests** that exercise a full request path in-process — using FastAPI's 
`TestClient` on the backend and React Testing Library rendering full component trees on the 
frontend. Every test file covers both the happy path and failure/edge cases, including 
invalid input, missing data, provider errors, and empty states.

External services are never called from tests but instead are mocked or stubbed:

| Dependency | How it's isolated |
|---|---|
| OpenAI / DeepSeek (LLM calls) | `SimpleNamespace` fake clients / `monkeypatch` swap `get_llm_client_and_model` |
| Crossref / Semantic Scholar | `httpx.AsyncClient` replaced with an in-memory `FakeAsyncClient` returning canned `FakeResponse` payloads |
| SMTP email | `send_smtp_email` monkeypatched to a no-op |
| Database | Each test gets an isolated temp SQLite file via an autouse `conftest.py` fixture; cache and CAPTCHA stores are cleared before and after every test |

This project does **not** include true end-to-end tests that hit a live Crossref/Semantic 
Scholar or a running Docker stack over the network. This is a deliberate scope trade-off. 
Real external calls would make CI flaky, due to rate limits and network availability, and 
non-deterministic.

Instead, `test_api.py`/`test_auth_api.py` on the backend and the component tests on the 
frontend give integration-level confidence. Full upload to verify to report and login to 
register to profile flows are exercised in-process, without leaving the machine running 
the tests.

`test_file_parser.py`'s PDF tests use a real sample PDF when present under `/pdfs`. 
They fall back to a synthetically generated one so the suite still runs in CI or on a fresh clone.

#### Backend (pytest)

```bash
cd backend
pytest                 # runs the full suite with coverage (see backend/pytest.ini)
pytest --no-cov        # skip the coverage gate while iterating locally
```


| Test file | What it covers |
|---|---|
| `test_api.py`, `test_auth_api.py` | End-to-end request flows via FastAPI `TestClient`: upload→verify→report, login/register/profile/password-reset, and the 400/404 error paths |
| `test_citation_parser.py` | APA/IEEE/Vancouver/Harvard parsing, PDF-glued references, numbered-list false positives (sad path) |
| `test_claim_extractor.py`, `test_llm_checkers.py` | LLM prompt construction, JSON parsing, retry-on-empty-response backoff, provider errors |
| `test_external_lookups.py` | Crossref/Semantic Scholar lookup, matched vs. unmatched results |
| `test_claim_citation_check.py`, `test_citation_inheritance.py`, `test_warning_flagging.py` | Core verification business logic: similarity assessment, citation inheritance across sentences, severity escalation rules |
| `test_file_parser.py`, `test_parser.py`, `test_preprocessor.py` | Upload validation (rejects unsupported types), PDF/DOCX/TXT extraction, text cleaning |
| `test_cache_repo.py`, `test_repositories.py` | Cache TTL/eviction, session and user persistence round-trips |
| `test_orchestrator.py`, `test_report_builder.py`, `test_output_structurer.py` | Pipeline wiring, streamed verification events, report summary statistics |

Together, these tests cover **data validation** (`test_api.py` rejects empty text and unknown session IDs), **business logic** (citation inheritance across sentences, warning severity escalation, claim–citation matching), and **error handling** (LLM provider failures, malformed responses, unsupported file types).

**Race conditions are not explicitly tested.** The backend uses a single SQLite file behind 
synchronous repository calls and an in-process dict for the cache, so concurrency tests were 
not prioritised given the request pattern this project handles. This is a known gap rather 
than an oversight, and concurrent access tests (e.g. simultaneous `cache_repo.set` calls) 
would be the next addition if the project continued.

#### Frontend (Vitest + React Testing Library)

```bash
cd frontend
npm test                # runs the full suite once (vitest run)
npm run test:watch      # re-runs on file changes
npm run test:coverage   # runs with a coverage report
```


| Test file | What it covers |
|---|---|
| `Auth.test.jsx` | Login/registration form validation and submission |
| `AppShell.test.jsx` | Layout/navigation rendering |
| `AppContext.test.jsx`, `useVerificationFlow.test.jsx` | Global auth/theme state and the verification-flow hook |
| `HomeView.test.jsx` | Text/file input validation, sample-document loading, run-verification submission |
| `HistoryView.test.jsx` | Pagination of past sessions |
| `ProcessingView.test.jsx`, `ProfileModal.test.jsx` | Progress-step rendering, profile field editing |
| `CombinedVerificationView.test.jsx` | Full report: tab navigation, severity filtering, clicking a document highlight to select the matching claim |
| `WarningsSection.test.jsx` | Empty state, per-warning severity badge, expand/collapse of What/Why/How guidance, click-to-select, default copy fallback |
| `CitationsReportSection.test.jsx` | Bibliographic field rendering, DOI link vs. "No DOI detected", Crossref/Semantic Scholar/not-found status badges, click-to-select without the DOI link swallowing the click |
| `DoiValidationSection.test.jsx` | Resolved/missing/invalid DOI states, keyboard (`Enter`) and click activation, compact-mode copy |
| `MetadataCheckSection.test.jsx` | Field-by-field comparison table, "not found" state, Semantic Scholar fallback notice, compact-mode row truncation |
| `VerificationDetailDrawer.test.jsx` | Claim vs. citation detail rendering, Escape key / backdrop / close-button dismissal, missing-DOI and no-citation-linked states |
| `analysisAdapter.test.js`, `api.test.js`, `citationReportModel.test.js`, `exportReport.test.js`, `reportHistory.test.js`, `severity.test.js` | Data-shaping and service-layer logic feeding the components above |


**Known gaps:** `App.jsx` (top-level shell), `Header.jsx`/`Footer.jsx` (static layout), and
the unmodified shadcn/ui primitives (`button.jsx`, `card.jsx`) remain untested. These are
either thin composition/static markup or third-party-derived components we did not author
logic for, so we prioritised the interactive report/verification components instead.
`ReportSidePanel.jsx` and a few report subsections (`GuidanceSection.jsx`,
`ReportSummarySection.jsx`) are also still low-coverage and would be the next candidates.

**Environment noise:** Running the test suite prints an error reading `Not implemented: window.scrollTo` from jsdom for a few tests, specifically `HistoryView` and `CombinedVerificationView`. This happens because jsdom, the simulated browser environment used by Vitest, does not implement real browser scrolling, so any code that calls `window.scrollTo` triggers this message. The error is harmless: it is printed to `stderr` as a warning, but it does not cause any test to fail.

GitHub Actions runs both suites and verifies the production frontend build on every push
and pull request.

### API reference

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check |
| `/api/upload` | POST | Upload text (JSON body) |
| `/api/upload-file` | POST | Upload file (multipart form) |
| `/api/verify` | POST | Run verification pipeline |
| `/api/report/{session_id}` | GET | Fetch structured report |
| `/api/cache/stats` | GET | Cache statistics |

---

## Changelog

### PR #1 — Basic framework: frontend + backend scaffolding

Established the project foundation with a working end-to-end skeleton:

- FastAPI backend with `/upload`, `/verify`, `/report` endpoints
- SQLite session storage — text and verification results persisted by session ID
- React + Vite frontend with home, processing, report, and help views
- nginx reverse proxy configuration (Docker)
- Docker Compose setup with health check and `depends_on: service_healthy`
- LLM integration (DeepSeek via OpenAI-compatible API) for claim extraction and semantic similarity checking
- Crossref and Semantic Scholar external API lookups
- In-memory processing cache keyed by content hash
- Rotating log files

### PR #2 — Frontend refactor + backend integration + citation detection rewrite

Major integration and accuracy work across the full stack:

**Frontend:**
- Refactored component structure (`verification/`, `report/`, `ui/`, `views/`)
- `CombinedVerificationView`: split-panel layout with annotated document on the left and accordion report on the right
- `useVerificationFlow` hook: coordinates upload → verify → report API calls with animated progress steps
- Citation style selector (APA / Harvard / IEEE / Auto) wired through to backend
- `analysisAdapter.js`: normalises `/api/verify` + `/api/report` responses into a single UI model
- Mock mode (`VITE_USE_MOCK=true`) for frontend development without a running backend

**Backend — citation style support:**
- Added `CitationStyle` enum (`auto`, `apa`, `harvard`, `ieee`) to Pydantic schemas
- `citation_style` column added to sessions table (with migration for existing databases)
- `/api/upload` and `/api/upload-file` now accept and store citation style
- Cache key updated to include citation style (`sha256(citation_style:text)`)

**Backend — citation detection rewrite (reference-first approach):**
- `citation_parser.py` completely rewritten with a reference-first architecture:
  - Detects the reference section header (`References`, `Bibliography`, `Works Cited`)
  - Parses reference list entries to extract author, year, title, DOI
  - Finds each reference's inline marker in the body text (`(Smith, 2021)`, `[1]`, narrative forms)
  - Falls back to inline-only regex scan when no reference section is found
  - Eliminates false positives from numbered lists and body-text author names
- `preprocessor.py` fixed: changed `\s+` → `[^\S\n]+` so newlines are preserved, allowing the reference-section header regex to match; reference list entries now excluded from sentence splitting
- `output_structurer.py`: replaced simple substring match with position-aware citation linking; added narrative-form fallback (`Smith (2021)` vs `(Smith, 2021)`)
- `claim_citation_check.py`: semantic similarity now uses citation title instead of bare raw marker when available

### PR #3 — Final Release — System Resilience & Advanced PDF Parsing
Production-level stability and complex document handling implemented for Demo 2 & Final:

**Backend & LLM Upgrades:**
- **Two-Pass PDF Parsing:** Implemented structural text cleaning and block decoding for complex PDF layouts.
- **LLM Failover Mechanism:** Added 6-attempt retry strategy rotating between DeepSeek and OpenAI to handle API rate limits and timeouts.
- **Crossref to Semantic Scholar Fallback:** Ensured 100% uptime for scholarly metadata lookups.

**Frontend & UX:**
- **Non-Accusatory Warnings:** Enforced supportive educational messaging (`Needs Checking`, `Possible Issue`) instead of misconduct jargon.
- **Enhanced Verification View:** Integrated split-panel document viewer with dynamic warning highlights.


## Roadmap

### Demo 1 — Fixes

| Item | Status |
|------|--------|
| Citation detection returning 0 results (preprocessor newline bug) | Fixed |
| Reference-first citation parser (was pattern-only, high false-positive rate) | Fixed |
| Citation style (APA/Harvard/IEEE) not passed from frontend to backend | Fixed |
| Docker healthcheck using `curl` (not available in python:3.12-slim) | Fixed |
| `.pdf` and `.docx` file upload & two-pass parsing | **Completed in Demo 2** |

### Demo 2 — New features and LLM improvements

**LLM / claim extraction (`claim_extractor.py`):**

| Item | Description |
|------|-------------|
| Dynamic text chunking | Currently hard-truncates input at 4,000 characters; long documents lose content. Split by paragraph/sentence, process each chunk, deduplicate results |
| JSON parse error handling | LLM occasionally returns malformed JSON; unprotected `json.loads` crashes the pipeline. Add `try/except` with retry and fallback to empty list |
| Singleton LLM client | `similarity_checker.py` creates a new `OpenAI(...)` client on every call. Move to module-level singleton (same pattern as `claim_extractor.py`) |
| Concurrent similarity checks | `claim_citation_check.py` runs similarity checks serially; convert to `asyncio.gather` to process all claims in parallel |
| Filter `needs_citation: false` claims | Claims the LLM marks as not needing a citation still go through the full downstream pipeline. Filter them out in the orchestrator before structuring |
| Prompt stability (few-shot examples) | Zero-shot prompt leads to inconsistent claim identification. Add 2–3 labelled examples (claim vs. non-claim) to stabilise output |
| `cannot_determine` handling | Similarity results of `cannot_determine` are silently ignored. Surface a low-priority notice to the user ("unable to assess — please verify manually") |

**Frontend:**

| Item | Description |
|------|-------------|
| Real-time character count | Text input should show live character count (e.g. `3,421 / 50,000`) |
| History records | Save session ID + document snippet + date to `localStorage` after verification; show a history panel in the header so users can reopen past reports |
| Report tabs (ALMOND-11/12/15/16) | `ReportView.jsx` was built for a 4-tab layout (In-Text Citations, Reference List, Database Checks, DOI Validation) but is currently disconnected from the real backend data model. Wire it up to `normalizeAnalysis` output |

### Final — Production deployment

| Item | Description |
|------|-------------|
| Cloud hosting | Deploy Docker Compose to a cloud VM (e.g. AWS EC2, DigitalOcean Droplet) with a domain and HTTPS (nginx + Let's Encrypt) |
| Session expiry | Add a cleanup job to delete sessions older than 30 days; return a clear "report expired" message when a stored session ID is no longer found |
| PostgreSQL migration | Replace SQLite with PostgreSQL for concurrent write safety at scale |
| Redis cache | Replace in-memory dict cache with Redis so cache survives backend restarts |
| About page | Fill in the `About` placeholder view with project description, team info, and academic integrity statement |
