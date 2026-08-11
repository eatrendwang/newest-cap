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

The test suites isolate external services, so they do not send email or call an LLM,
Crossref, or Semantic Scholar.

```bash
# Backend unit and API integration tests with coverage
cd backend
pytest

# Frontend component and service tests
cd frontend
npm test

# Frontend coverage report
npm run test:coverage
```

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
