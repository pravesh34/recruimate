# RecruiMate: AI Career & Interview Coach

[![tests](https://github.com/pravesh34/recruimate/actions/workflows/tests.yml/badge.svg)](https://github.com/pravesh34/recruimate/actions/workflows/tests.yml)

RecruiMate helps you prepare for a job, end to end. Upload your resume, compare it with a real job posting,
see exactly which skills are missing, get a study plan, and practise a mock interview with a voice
interviewer. It works **offline with no API keys**, and gets smarter when you connect a free AI model.

> RecruiMate is for candidates. It never applies to jobs or contacts employers for you.

## What you can do

- **Read your resume.** Upload a PDF, Word or text file; RecruiMate pulls out your skills, experience and projects, and suggests fixes.
- **Check a job match.** Paste a job description or link and get a score you can trust, with the evidence behind it: matched, partial and missing skills.
- **Close the gaps.** Get a prioritised roadmap with topics, practice projects and time estimates, and tick tasks off as you go.
- **Practise interviews.** A voice interviewer asks role-specific questions one at a time, follows up on your answers, and gives you a scored report at the end.
- **Track real jobs.** Import live postings into your own job pool, rank them against your resume, tailor your resume for one, and track applications.
- **See progress.** Charts for your match scores, interview scores and study progress over time.
- **Light or dark.** Switch themes from the sidebar or Settings.

## Quick start

You need **Python 3.10+** and **Node.js 18+** (macOS or Linux). **Windows:** open Git Bash in the project folder and run `bash windows.sh`: it installs Python and Node with winget if they are missing, installs everything, and opens the app (`--help` lists the options, `--docker` runs it in Docker Desktop instead).

```bash
git clone https://github.com/pravesh34/recruimate.git
cd recruimate
./test.sh     # checks your setup, installs everything, runs all the tests
./r.sh        # starts the app and opens it in your browser
```

Open **http://localhost:5173**. Press **Ctrl+C** in the terminal to stop.

`./test.sh --run` does both in one go.

<details>
<summary>Prefer to run the steps yourself?</summary>

```bash
# Backend (terminal 1)
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example ../.env          # optional; the defaults work offline
uvicorn app.main:app --host 127.0.0.1 --port 8000

# Frontend (terminal 2)
cd frontend
npm install
npm run dev                         # http://localhost:5173
```

To serve everything from one port instead, run `npm run build` in `frontend/`; the backend then serves the
app at http://127.0.0.1:8000. With Docker: `docker compose up --build` (app on http://localhost:3000).
</details>

## Mock interviews with voice

The interview works like a real call:

1. The interviewer greets you and asks a question out loud.
2. The microphone switches on and your words appear in the answer box as you speak. You can edit them.
3. Press **Enter** to send (Shift + Enter adds a new line).
4. The interviewer acknowledges your answer, sometimes asks a follow-up, then moves on.
5. At the end you get a report: an overall score, six scored dimensions, strengths, what to improve, and feedback on every answer.

The interviewer behaves like an interviewer, not a coach: no scores or tips during the conversation. Prefer
typing? Click **Type** above the answer box.

**Camera.** During an interview your own camera (a laptop's built-in one or a USB webcam, on
Windows or macOS) shows beside the chat. Allow it when the browser asks. The video stays in your
browser and is never recorded or sent. With no camera, the panel asks you to connect a webcam.

**Interviewer voice.** Set `TTS_ENGINE` in `.env`:

| `TTS_ENGINE` | What you hear |
| --- | --- |
| `auto` (default) | Pocket TTS if it is installed, otherwise your computer's own voice |
| `pocket` | [Pocket TTS](https://github.com/kyutai-labs/pocket-tts), a natural voice that runs on your own CPU (Alba by default, or Marius or Javert) |
| `browser` | Your computer's own voice. Nothing extra to install |
| `off` | No voice. Answering by microphone still works |

Pocket TTS is optional because it needs PyTorch (about 1 GB):

```bash
cd backend && source .venv/bin/activate
pip install -r requirements-voice.txt
```

## Connect an AI model (optional)

Everything works offline in **heuristic mode**. Connecting a model gives richer resume reading, smarter
matching, personalised roadmaps and more natural interviews. Add keys in **Settings** inside the app, or in `.env`:

| Provider | What you need | Notes |
| --- | --- | --- |
| [Groq](https://console.groq.com) | API key | Fast, free tier. A good first choice |
| [OpenRouter](https://openrouter.ai) | API key | One key, many free models |
| [Gemini](https://aistudio.google.com) | API key | Good for long documents |
| Ollama | Nothing | Runs models on your own machine |
| OpenCode / custom | URL (+ password) | Any OpenAI-compatible endpoint you approve |

```env
DEFAULT_PROVIDER=groq
GROQ_API_KEY=your_key
OPENROUTER_API_KEY=your_key      # optional backup if the first provider fails
```

Each part of the app can use a different provider (**Settings → Agent routing**). If a provider fails or
its free quota runs out, RecruiMate moves to the next one, then to offline mode. Nothing breaks.

## Useful settings

All settings live in `.env` (copy `.env.example`). The ones people change most:

| Setting | Default | What it does |
| --- | --- | --- |
| `DEFAULT_PROVIDER` | `heuristic` | Which AI provider to use (`heuristic` means offline) |
| `TTS_ENGINE` | `auto` | Interviewer voice: `auto`, `pocket`, `browser` or `off` |
| `AUTH_ENABLED` | `false` | Turn on accounts so each person has separate data |
| `JWT_SECRET` | dev value | **Must** be changed before turning on accounts |
| `AI_DAILY_REQUEST_LIMIT` | `200` | Daily cap on AI calls per user (`0` = no cap) |
| `MAX_UPLOAD_MB` | `10` | Largest resume file accepted |
| `EMBEDDINGS_BACKEND` | `auto` | `hashed` skips the optional heavy embedding model |

## Edge cases and troubleshooting

**Setup**
- **Python or Node too old or missing:** `./test.sh` stops with a clear message. Install Python 3.10+ and Node 18+.
- **`python3 -m venv` fails on Debian/Ubuntu:** install it with `sudo apt install python3-venv`.
- **Packages copied from another computer:** if `frontend/node_modules` came from a different OS or CPU (for example macOS to Linux), `./test.sh` notices and reinstalls it.
- **Behind a proxy or offline:** the first install needs internet. After that the app and tests run offline.
- **Windows:** run `bash windows.sh` in Git Bash (or `./test.sh` and `./r.sh` in WSL). If Python or Node was just installed and is not found, close and reopen Git Bash.
- **Slow first install on a phone (Termux) or small device:** some packages compile from source; give it a few minutes.

**Running**
- **Port 8000 or 5173 already in use:** `./r.sh` stops whatever is using it (usually an earlier run that was not closed). `./test.sh` picks a free port instead.
- **No `.env` file:** `./test.sh` creates one from `.env.example`. The defaults work with no keys.
- **No AI key, provider down, or free quota used up:** the app falls back to offline mode for that request and keeps working.
- **Accounts turned on with the default `JWT_SECRET`:** startup fails in production on purpose. Set a long random secret (`openssl rand -hex 32`).

**Voice and microphone**
- **Pocket TTS not installed:** the interviewer uses your computer's voice automatically.
- **First spoken line is slow:** Pocket TTS loads its model the first time (it downloads once). `./r.sh` warms it up in advance.
- **No sound when the interview starts:** browsers block audio until you click on the page once.
- **Camera blocked or busy on Windows:** check Settings > Privacy & security > Camera, close apps such as Teams or Zoom, then reload.
- **Microphone blocked:** allow it from the address bar, or click **Type** to answer by keyboard.
- **Firefox:** it has no speech recognition, so the interview opens in typing mode.
- **Typing while the mic is on:** the mic pauses so your edits are not overwritten. Click **Resume mic** to keep talking.
- **Want silence:** set `TTS_ENGINE=off`. The microphone still works.

**Resumes and jobs**
- **Scanned PDF (an image of text):** it cannot be read; export a text-based PDF or upload a Word file.
- **File too large:** files over `MAX_UPLOAD_MB` (10 MB) are rejected.
- **Job link to a private or local address:** rejected for safety; paste the description instead.
- **Job site blocks reading the page:** paste the job description text instead of the link.

## Testing

```bash
./test.sh
```

It runs the whole backend test suite (113 tests, offline, no keys), builds the frontend, and starts the
server against a temporary database to make sure it answers. It never touches your real data. GitHub
Actions runs the same tests on every push.

To run only the backend tests:

```bash
cd backend && source .venv/bin/activate && pytest -q
```

## Privacy

- Your resumes, reports and interviews stay in a local SQLite database (`backend/data/`, never committed to git).
- Nothing leaves your machine unless you connect an AI provider; then only the text needed for that request is sent.
- API keys are stored on the server and never sent to the browser.
- Speech is recognised in your browser; no audio is uploaded.
- Interview scoring judges content only, never accent, appearance or any personal characteristic.
- **Settings → Delete all data** removes everything.

## Project layout

```text
recruimate/
├── backend/            FastAPI app, AI agents, scoring, tests
│   ├── app/            api/, agents/, services/, gateway/, database/
│   ├── tests/
│   ├── requirements.txt          everything the backend needs
│   └── requirements-voice.txt    optional Pocket TTS voice
├── frontend/           React + Vite + Tailwind app
├── docs/ARCHITECTURE.md          how it works inside, for developers
├── .env.example        all settings, with comments
├── test.sh             set up and test everything
└── r.sh                run the app
```

The full API is listed at http://127.0.0.1:8000/docs while the backend is running.

## Limits

- Scores are preparation feedback, not hiring decisions.
- Matching is only as good as the resume text; scanned PDFs need OCR first.
- Free AI quotas can change without notice. The app falls back to offline mode when they run out.
