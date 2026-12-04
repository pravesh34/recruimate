# RecruiMate — AI Career & Interview Coach

RecruiMate is a **candidate-side** AI preparation platform. Upload a resume, compare it with a real job
description, understand exactly which skills are missing, get a learning roadmap, and practise a scored mock
interview. It is **not** a recruiter ATS and never submits applications or contacts employers.

![stack](https://img.shields.io/badge/Backend-FastAPI%20%2B%20LangGraph-0d1b4b?style=flat-square)
![stack](https://img.shields.io/badge/Frontend-React%20%2B%20Vite%20%2B%20Tailwind-2559e8?style=flat-square)
![offline](https://img.shields.io/badge/Offline-heuristic%20mode-12b981?style=flat-square)
[![tests](https://github.com/pravesh34/recruimate/actions/workflows/tests.yml/badge.svg)](https://github.com/pravesh34/recruimate/actions/workflows/tests.yml)

## What it does

| Module | Outcome |
| --- | --- |
| Resume intelligence | Extracts skills, experience, projects, education; flags weaknesses and concrete fixes |
| Job intelligence | Separates required vs preferred skills, responsibilities, experience and education |
| Compatibility | Explainable weighted score (skills 40%, experience 25%, projects 20%, education 10%, certs 5%) |
| Skill gap | Prioritised roadmap with topics, practice projects, effort estimates and task tracking |
| Interview prep | Technical, project, HR, behavioural and problem-solving questions with expected points |
| Mock interview | One question at a time, follow-ups, six-dimension scoring and a final report |
| Target job pool | Import real postings from Remotive/RemoteOK into a **private per-candidate pool**; ranked against your resume |
| Plan of approach | Compatibility + prioritised roadmap for one pool job, or one combined plan across the whole pool |
| Resume tailoring | Real resume bullets reordered to prove a job's requirements + cover-letter draft, exportable as print-ready HTML/Markdown |
| Application pipeline | Track jobs new → applied → offer with notes and follow-up dates; distinct from the target pool used for scoring and prep |
| Cross-pool insights | "Learn one skill, unlock N more jobs" — gaps aggregated across every target job |
| Analytics | Compatibility trend, interview trend, repeated gaps, study progress |
| Helper chatbot | Floating assistant that explains the app, scoring and privacy; honest about its limits |
| Settings | Provider/model selection, per-agent routing, health checks, usage logs, data deletion |

**Key differentiator:** it does not stop at “you are a 75% match”. It shows the evidence behind the number,
turns gaps into tasks, and measures whether your interviews improve. The whole flow can run on **real,
live job postings** imported straight from public job boards.

📖 **Full architecture & every technology decision (X vs Y): [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**

## Architecture

```mermaid
flowchart TD
    U[Candidate] --> UI[React + Vite dashboard]
    UI --> API[FastAPI]
    API --> S[Supervisor Agent]
    S --> R[Resume Agent]
    S --> J[Job Agent]
    R --> P[Candidate profile]
    J --> Q[Job profile]
    P --> M[Compatibility Agent]
    Q --> M
    M --> G[Gap Analysis Agent]
    G --> I[Interview Preparation Agent]
    I --> MOCK[Mock Interview state machine]
    MOCK --> F[Evaluation + report]
    S --> DB[(SQLite)]
    S --> GW[LLM Gateway]
    GW --> OR[OpenRouter]
    GW --> GR[Groq]
    GW --> GE[Gemini]
    GW --> OC[OpenCode server]
    GW --> OL[Ollama]
    GW --> CU[Custom OpenAI-compatible]
```

The supervisor graph is built with **LangGraph** when available. If the optional package is missing, the exact
same DAG (resume + job in parallel → compatibility → gaps → interview → report) runs through an async fallback
orchestrator. The UI reports which engine was used.

### Agents

- **Resume Agent** – PDF/DOCX/TXT parsing + structured extraction; merges deterministic parsing with an LLM when one is configured, so a model cannot erase facts it missed.
- **Job Agent** – required/preferred split, responsibilities, education, minimum years, role category.
- **Compatibility Agent** – deterministic weights plus embedding similarity, then an LLM recruiter review for single-job analysis: it credits equivalent skills only when it can quote the resume, rewrites the explanation, and its holistic score is blended 40% with the 60% deterministic score. Bulk pool ranking stays deterministic for speed.
- **Gap Analysis Agent** – LLM-personalised roadmap (projects, milestones, hours) on top of a deterministic priority order; never fabricates course links.
- **Interview Agent** – question bank + answer evaluation. LLM scores are blended 60/40 with deterministic checks and the weighted overall is always recomputed.
- **Supervisor** – typed shared state, parallel resume/job branches, bounded work, error capture and activity trace.
- **Chatbot Agent** – the floating helper. Guarded by a system prompt and a refusal policy. With **Use my data**
  on it sees a short summary of the user's own resume, latest match, roadmap and interview scores; it degrades
  to canned offline answers without a key.

### Multi-agent LLM routing

Each agent runs on its own provider so no single free quota carries the whole pipeline (`AGENT_ROUTES` in `.env`):

| Agent | Default route | Why |
| --- | --- | --- |
| Chatbot, Compatibility review | Groq `openai/gpt-oss-20b` | ~1–3 s replies |
| Interview, Gap roadmap | Groq `openai/gpt-oss-120b` | strongest scoring and planning |
| Resume, Job parsing | Gemini `gemini-3.5-flash-lite` | long documents |
| Any failure / rate limit | next configured provider (OpenRouter, …) | resilience |

An agent whose provider has no key uses the next configured cloud provider. Invalid structured output is
repaired with one retry. Settings → Agent routing shows what each agent is using right now.

### Voice mock interviews

The mock interview is voice-first. The interviewer greets you, asks one question at a time, briefly
acknowledges each answer and asks natural follow-ups; scores and feedback come in the report at the end. After
the interviewer speaks, the microphone opens and your words appear in the answer box as you talk
(browser speech recognition: Chrome, Edge, Safari; no audio is uploaded). Press **Enter** to send. Typing is one
click away.

The interviewer's voice is set by `TTS_ENGINE` in `.env`:

| `TTS_ENGINE` | Voice |
| --- | --- |
| `auto` (default) | [Kyutai Pocket TTS](https://github.com/kyutai-labs/pocket-tts) if it is installed, otherwise the computer's own voice |
| `pocket` | Pocket TTS, running locally on the CPU (Alba by default; Marius and Javert are alternatives) |
| `browser` | The computer's own voice (macOS, Windows or Linux system voices); nothing extra to install |
| `off` | The interviewer does not speak; answering by microphone still works |

Pocket TTS pulls in PyTorch (about 1 GB), so it is optional:

```bash
pip install -r backend/requirements-voice.txt   # only on machines that should use Pocket TTS
```

### LinkedIn / Indeed job search

Install [`jobs-cli`](https://github.com/thedavidweng/jobs-cli) and set `JOBS_CLI_ENABLED=true` (and
`JOBS_CLI_BIN` if it is not on `PATH`). Search works without a LinkedIn login. When the CLI cannot open a
LinkedIn job's details in guest mode, RecruiMate reads that one public posting page on the user's click.
Read-only: RecruiMate never applies or contacts employers.

## Quickstart

### 1. Backend

```bash
cd backend
python3 -m venv .venv
# Reuse system numpy/scipy on constrained devices:
# python3 -m venv --system-site-packages .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example ../.env        # optional
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

API docs: <http://127.0.0.1:8000/docs> · health: `/api/health`.

The app starts in **heuristic mode** with no API keys. Resume parsing, compatibility scoring, roadmaps and
basic mock interviews all work offline.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173, proxies /api to :8000
```

For a single-service deployment:

```bash
cd frontend && npm run build
# FastAPI automatically serves frontend/dist at http://127.0.0.1:8000
```

### Large devices / Android Termux notes

- `pydantic-core` may compile from source on Termux; allow several minutes the first time.
- `sentence-transformers` is optional and heavy (PyTorch). The built-in hashed embedding backend is used when it
  is absent. Set `EMBEDDINGS_BACKEND=hashed` to skip the import attempt.
- `pypdf` handles text-based PDFs. Scanned PDFs need OCR and are rejected with a clear message.

## LLM providers

Configure providers in the **Settings** page (stored server-side) or through environment variables. Environment
values act as defaults; values saved in the UI take precedence.

| Provider | Endpoint | Credential |
| --- | --- | --- |
| Heuristic | none | none |
| OpenRouter | `https://openrouter.ai/api/v1` | API key |
| Groq | `https://api.groq.com/openai/v1` | API key |
| Gemini | Google Generative Language API | API key |
| OpenCode | `http://127.0.0.1:8080` | Basic auth password |
| Ollama | `http://127.0.0.1:11434/v1` | none |
| Custom | any approved OpenAI-compatible host | optional |

Recommended first integration: **OpenRouter** (one key, many free models) or **Groq** (fast free tier).

```env
DEFAULT_PROVIDER=groq
GROQ_API_KEY=your_key
GROQ_MODEL=openai/gpt-oss-120b

# Fallback provider (used automatically when the primary fails)
OPENROUTER_API_KEY=your_key
OPENROUTER_MODEL=nvidia/nemotron-3-ultra-550b-a55b:free
```

Model slugs change on these platforms (e.g. Groq retired `llama-3.3-70b-versatile`). Check the current
list on the provider console or via `GET /api/providers/models?provider=groq`.

### Daily request budget

Free tiers are finite, so the gateway enforces a per-user, per-UTC-day cap on successful LLM calls:

```env
AI_DAILY_REQUEST_LIMIT=200   # 0 disables the cap
```

When the cap is hit the call is logged with `status=budget` and agents gracefully fall back to
heuristic mode for the rest of the day — nothing errors, nothing drains the quota.

Free variants are rate limited (OpenRouter documents limits such as 20 req/min and 50 req/day; check current
terms). RecruiMate does not silently fall back to a paid model: set `ALLOW_PAID_FALLBACK=false` (default) and mark
paid providers explicitly.

### OpenCode adapter

OpenCode is an **agent runtime**, not an OpenAI-compatible inference endpoint. The adapter uses its documented
session API:

1. `POST /session` — create a temporary session
2. `POST /session/{id}/message` — submit the prompt
3. Poll `GET /session/{id}/message` if the server responds asynchronously
4. `DELETE /session/{id}` — clean up

Start a restricted instance:

```bash
OPENCODE_SERVER_PASSWORD="your-secret" \
opencode serve --hostname 127.0.0.1 --port 8080
```

```env
OPENCODE_BASE_URL=http://127.0.0.1:8080
OPENCODE_USERNAME=opencode
OPENCODE_PASSWORD=your-secret
```

Do not give this instance access to uploaded resumes, arbitrary shell execution or unrelated tools. The adapter
sends a single text prompt and extracts assistant text only; it never calls `/v1/chat/completions`.

### Per-agent routing

Settings → **Agent routing** lets each agent use a different provider/model. For example, resume extraction on a
fast structured-output model and mock interviews on a stronger conversational model. Compatibility and gap
analysis ignore routing because they are deterministic.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/auth/status` | Whether auth is on, demo accounts, verification channels |
| POST | `/api/auth/register` | Start email-first registration and send a one-time code |
| POST | `/api/auth/register/complete` | Verify the code, set the password, sign in |
| POST | `/api/auth/verify` | Verify an email/SMS channel |
| POST | `/api/auth/login` | Exchange credentials for an access token + refresh session |
| POST | `/api/auth/refresh` | Rotate a refresh token (single use, replay revokes the family) |
| POST | `/api/auth/logout` | Revoke a refresh session |
| GET | `/api/auth/me` | The signed-in account |
| GET/POST | `/api/auth/sessions` | List sessions; revoke one by id |
| POST | `/api/auth/change-password` | Change password and revoke other sessions |
| POST | `/api/resume/upload` | Upload and parse a resume |
| GET | `/api/resume/profile` | Latest candidate profile |
| DELETE | `/api/resume/{id}` | Delete resume + linked reports |
| POST | `/api/jobs/analyze` | Analyse pasted text or a public URL |
| POST | `/api/jobs/pool/import` | Import real postings from Remotive/RemoteOK into your pool |
| GET | `/api/jobs/pool` | List your target job pool |
| POST | `/api/jobs/pool/add` | Add one job from a URL or pasted description |
| DELETE | `/api/jobs/pool/{id}` | Remove a pool job (own rows only) |
| GET | `/api/jobs/match-resume` | Rank the pool against a resume (`include_shared` adds demo postings) |
| GET | `/api/jobs/pool/insights` | Skill-unlock ranking + pool fit aggregate |
| POST | `/api/jobs/tailor` | Reorder real resume bullets for one pool job + cover-letter draft |
| GET | `/api/jobs/tailor/export` | Download the tailored application (HTML/Markdown) |
| POST | `/api/compatibility/analyze` | Deterministic compatibility + optional roadmap |
| GET | `/api/compatibility/{id}` | Retrieve a report |
| POST | `/api/analysis/run` | Full supervisor workflow |
| POST | `/api/skill-gaps/generate` | Generate roadmap from a report |
| POST | `/api/skill-gaps/generate-for-job` | Plan of approach for one pool job |
| POST | `/api/skill-gaps/generate-for-pool` | One combined roadmap across the whole pool |
| PATCH | `/api/skill-gaps/tasks/{id}` | Track learning progress |
| POST | `/api/interviews/prep` | Generate a question bank |
| POST | `/api/interviews` | Start a mock session |
| POST | `/api/interviews/for-job` | Mock interview against a pool job |
| POST | `/api/interviews/{id}/answer` | Submit one answer |
| POST | `/api/interviews/{id}/complete` | Finish early and report |
| GET/POST/PATCH/DELETE | `/api/pipeline*` | Application pipeline: stages, notes, follow-ups |
| GET | `/api/dashboard` | Dashboard aggregates |
| GET | `/api/analytics` | Trends, weak skills, preparation |
| GET/PUT | `/api/providers*` | Configuration, health, models, routing, usage |
| GET/POST/DELETE | `/api/jobs-cli*` | Local `jobs-cli` bridge: search, detail, import, sync, bookmarks, tracking |
| POST | `/api/chatbot/reply` | Ask the floating helper a question |
| GET | `/api/chatbot/self` | What the helper knows about itself |
| GET | `/api/account` | Account overview |
| DELETE | `/api/account/data` | Delete all personal data |

All endpoints except `/api/health` require a bearer token **only if** `API_TOKEN` is set. Empty means trusted
local mode.

### Accounts and authentication

`AUTH_ENABLED=true` turns on multi-user accounts: every candidate gets their own job pool, resumes, reports
and pipeline. Access tokens are short-lived; refresh tokens are stored hashed, rotate on every use, and are
grouped into a login family so a replayed token revokes the whole chain. Optional email/SMS one-time codes
protect new registrations — see `AUTH_VERIFY_EMAIL_ENABLED`, `AUTH_VERIFY_SMS_ENABLED` and the SMTP/Twilio
settings in `.env.example`. Without a verification channel configured, registration is a single step.

With `AUTH_ENABLED=false` (the default) the app runs in trusted-local mode: one shared local account, no
login screen, and every candidate's data lives in the same database.

## Testing

```bash
cd backend
source .venv/bin/activate
pytest -q
```

Coverage includes resume/job parsing, skill aliases, deterministic scoring, roadmap generation, answer
evaluation, all gateway adapters with a fake transport, OpenCode session lifecycle, provider failures, API
end-to-end flows, database persistence, privacy deletion, the daily AI budget, job-board import (faked
transport), the target job pool and its per-candidate isolation, multi-user auth and token rotation, pipeline
tracking, cross-pool insights, resume tailoring and the chatbot helper.

The test suite sets `EMBEDDINGS_BACKEND=hashed` and `DEFAULT_PROVIDER=heuristic`, so it needs no network or keys.
GitHub Actions runs the backend suite and the frontend production build on every push and pull request
(`.github/workflows/tests.yml`).

## PWA

The frontend ships a web manifest and generated icons (`scripts/make_icons.py`, stdlib-only). Open the app in
Android Chrome at `http://127.0.0.1:5173` (a secure context) and use **Add to Home screen** to install it as a
standalone app — no Play Store, no build tools needed on the phone.

## Security & privacy

- Resumes and analyses are stored in local SQLite; uploaded files live under `backend/data/uploads` with
  restrictive permissions.
- The frontend uploads resumes to the app backend for parsing and storage. When an external AI provider is
  enabled, relevant resume text or chatbot messages/history may be sent to that provider for processing.
- API keys are stored server-side and returned only as a masked hint. They are never placed in browser storage.
- Provider selection is explicit; the UI warns before a paid provider is enabled.
- Job URLs are SSRF-checked: private/loopback/link-local/metadata addresses are rejected.
- Custom endpoints must be listed in `ALLOWED_CUSTOM_HOSTS`; official providers are pinned to official hosts.
- Resume text is truncated before external calls and never includes credentials.
- Mock evaluation ignores accent, appearance and protected characteristics by prompt and by design.
- Verification codes are hashed at rest, expire after `AUTH_OTP_EXPIRY_MINUTES` and are consumed on use;
  login failures are rate-limited per IP + email and never reveal whether an account exists.
- `DELETE /api/account/data` and the Settings danger zone remove documents, credentials and history.
- The app does not submit applications, contact employers or invent qualifications.

## Project structure

```text
recruimate/
├── backend/
│   ├── app/
│   │   ├── main.py, config.py
│   │   ├── agents/          # 6 specialist agents + base
│   │   ├── gateway/         # adapters, manager, fallback policy
│   │   ├── graph/           # LangGraph state, nodes, supervisor
│   │   ├── services/        # parsing, embeddings, scoring, roadmap, interview, verification
│   │   ├── api/             # resume, jobs, compatibility, gaps, interviews, pipeline, providers, dashboard, auth, chatbot
│   │   ├── database/        # SQLAlchemy models
│   │   ├── prompts/         # provider-agnostic prompts
│   │   └── utils/           # SSRF-safe URL fetching
│   ├── tests/
│   └── data/                # SQLite + uploads (gitignored)
├── frontend/
│   └── src/
│       ├── pages/           # 12 pages
│       ├── components/      # layout, score cards, charts, chat, pipeline, gateway UI
│       └── services/        # axios client + auth context + formatters
├── .env.example
├── docker-compose.yml
└── README.md
```

## Known limits

- Compatibility is only as good as the resume text. Scanned PDFs need OCR.
- The offline hashed embedding backend is lexical; sentence-transformers improves semantic matching but does not
  change the scoring weights.
- Free provider quotas can change without notice. The gateway surfaces errors and never hides a failed call.
- OpenCode server API versions differ; the adapter handles both direct-message and history-polling responses, but
  a highly customised server may need configuration adjustments.
- Scores are preparation feedback, not hiring decisions.

## Definition of done

- [x] Upload a resume and extract a structured profile
- [x] Analyze a job description or fetch a public posting
- [x] Receive an explainable compatibility report with matched/partial/missing skills
- [x] Identify skill gaps and generate a personalized roadmap
- [x] Generate role-specific interview questions
- [x] Complete a one-question-at-a-time mock interview with follow-ups
- [x] Receive performance feedback and track progress
- [x] Switch between OpenRouter, Groq, Gemini, OpenCode, Ollama and custom providers without touching agent code
- [x] Remain usable offline and when a provider fails
- [x] Keep every candidate's data separate with accounts, rotating sessions and optional one-time-code verification
- [x] Answer app questions from a guarded in-app helper that never touches personal data on its own
