#!/usr/bin/env bash
# RecruiMate on Windows: install everything and start the app, in one command.
#
# Run it from Git Bash (comes with Git for Windows, https://git-scm.com/download/win):
#
#   bash windows.sh            install what is missing, start the app, open the browser
#   bash windows.sh --voice    the same, plus the natural Pocket TTS interviewer voice (~1 GB, PyTorch)
#   bash windows.sh --test     also run the backend tests before starting
#   bash windows.sh --install  install only, do not start
#   bash windows.sh --docker   run it with Docker Desktop instead (http://localhost:3000)
#   bash windows.sh --help     show this help
#
# Press Ctrl+C to stop the app.
#
# Cases it handles:
#   • Python 3.10+ or Node 18+ missing → installs them with winget (built into Windows 10/11)
#   • The fake "python" that only opens the Microsoft Store → ignored; the py launcher is preferred
#   • Tools installed just now are not on PATH yet → found in their default install folders
#   • backend/.venv or frontend/node_modules copied from macOS/Linux → rebuilt for Windows
#   • No .env → created from .env.example (works offline, no API keys needed)
#   • Ports 8000/5173 held by an earlier run → that process is stopped
#   • Ctrl+C → the backend, the frontend and their child processes are all stopped
#   • Paths with spaces → every path is quoted
#   • Run from WSL or Linux/macOS → tells you to use ./r.sh instead
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_PORT=8000
FRONTEND_PORT=5173
URL="http://localhost:${FRONTEND_PORT}"
VOICE=false; RUN_TESTS=false; START=true; DOCKER=false

for arg in "$@"; do
  case "$arg" in
    --voice) VOICE=true ;;
    --test) RUN_TESTS=true ;;
    --install) START=false ;;
    --docker) DOCKER=true ;;
    -h|--help) sed -n '2,24p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)"; exit 2 ;;
  esac
done

say() { printf '\033[1;34m▸ %s\033[0m\n' "$*"; }
ok() { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m✗ %s\033[0m\n' "$*"; exit 1; }

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) ;;
  *) fail "This script is for Git Bash on Windows. On macOS, Linux or WSL run ./test.sh and ./r.sh instead." ;;
esac

# Windows-style folders (C:\Users\…) as Git Bash paths (/c/Users/…).
LAD="$(cygpath -u "${LOCALAPPDATA:-C:\\Users\\${USERNAME:-user}\\AppData\\Local}" 2>/dev/null)"

open_browser() { cmd.exe //c start "" "$1" >/dev/null 2>&1 || explorer.exe "$1" >/dev/null 2>&1 || true; }

wait_for() {  # wait_for URL NAME SECONDS
  for _ in $(seq 1 "$3"); do
    curl -fs "$1" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

have_winget() { command -v winget.exe >/dev/null 2>&1 || command -v winget >/dev/null 2>&1; }

winget_install() {  # winget_install ID NAME
  have_winget || fail "$2 is missing and winget is not available. Install $2 yourself, then run this again."
  say "Installing $2 with winget (accept the Windows prompt if one appears)…"
  winget.exe install --id "$1" -e --silent --accept-package-agreements --accept-source-agreements \
    || warn "winget reported a problem installing $2; checking whether it is usable anyway"
}

# version_ge 3.12.1 3.10 → true when the first version is at least the second (major.minor)
version_ge() {
  awk -v a="$1" -v b="$2" 'BEGIN { split(a, x, "."); split(b, y, ".");
    if (x[1] + 0 != y[1] + 0) exit !(x[1] + 0 > y[1] + 0); exit !(x[2] + 0 >= y[2] + 0) }'
}

# =============================================================== Docker mode
if $DOCKER; then
  say "Docker mode"
  command -v docker >/dev/null 2>&1 || {
    warn "Docker is not installed."
    winget_install Docker.DockerDesktop "Docker Desktop"
    fail "Docker Desktop was installed. Start it from the Start menu (a restart may be needed), then run: bash windows.sh --docker"
  }
  docker info >/dev/null 2>&1 || fail "Docker Desktop is not running. Start it, wait until it says 'Engine running', then run this again."
  [ -f "$ROOT/.env" ] || { cp "$ROOT/.env.example" "$ROOT/.env" && ok "Created .env from .env.example"; }
  cd "$ROOT" || exit 1
  docker compose up -d --build || fail "docker compose failed (see the output above)"
  wait_for "http://localhost:3000" "App" 120 || fail "The app did not answer on http://localhost:3000 within 2 minutes (docker compose logs)"
  say "RecruiMate is running at http://localhost:3000  (stop it with: docker compose down)"
  open_browser "http://localhost:3000"
  exit 0
fi

# =============================================================== 1. Python
say "Checking Python"
find_python() {
  PY=""
  local cand v
  # The py launcher first; "python" may be the Microsoft Store stub that prints nothing.
  for cand in "py -3.12" "py -3.13" "py -3.11" "py -3.10" "py -3" python python3 \
              "$LAD/Programs/Python/Python312/python.exe" \
              "$LAD/Programs/Python/Python313/python.exe" \
              "$LAD/Programs/Python/Python311/python.exe" \
              "/c/Program Files/Python312/python.exe" "/c/Program Files/Python313/python.exe"; do
    case "$cand" in /*|[A-Za-z]:*) [ -x "$cand" ] || continue ;; *) command -v "${cand%% *}" >/dev/null 2>&1 || continue ;; esac
    # shellcheck disable=SC2086  # "py -3.12" must split into command and flag; full paths are tested quoted
    if [ -x "$cand" ]; then v=$("$cand" -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null)
    else v=$($cand -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null); fi
    v=${v//$'\r'/}
    [ -n "$v" ] && version_ge "$v" "3.10" && { PY="$cand"; PYV="$v"; return 0; }
  done
  return 1
}
if ! find_python; then
  winget_install Python.Python.3.12 "Python 3.12"
  find_python || fail "Python 3.10+ still not found. Close Git Bash, open it again, and rerun: bash windows.sh"
fi
ok "Python $PYV ($PY)"

# =============================================================== 2. Node.js
say "Checking Node.js"
find_node() {
  local dir
  for dir in "" "/c/Program Files/nodejs" "$LAD/Programs/nodejs"; do
    [ -n "$dir" ] && { [ -x "$dir/node.exe" ] || continue; export PATH="$dir:$PATH"; }
    command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1 || continue
    NODEV=$(node -v 2>/dev/null | tr -d '\r' | sed 's/^v//')
    [ -n "$NODEV" ] && version_ge "$NODEV" "18.0" && return 0
  done
  return 1
}
if ! find_node; then
  winget_install OpenJS.NodeJS.LTS "Node.js LTS"
  find_node || fail "Node.js 18+ still not found. Close Git Bash, open it again, and rerun: bash windows.sh"
fi
ok "Node $NODEV, npm $(npm -v 2>/dev/null | tr -d '\r')"
command -v curl >/dev/null 2>&1 || fail "curl not found. It ships with Git Bash; reinstall Git for Windows."

# =============================================================== 3. settings
say "Settings"
if [ -f "$ROOT/.env" ]; then ok ".env found"
else cp "$ROOT/.env.example" "$ROOT/.env" && ok "Created .env from .env.example (offline mode, no keys needed)"; fi

# =============================================================== 4. backend
say "Backend packages"
cd "$ROOT/backend" || fail "backend/ folder not found"
VPY="$ROOT/backend/.venv/Scripts/python.exe"
if [ -d .venv ] && [ ! -x "$VPY" ]; then
  warn "backend/.venv was made on another OS; rebuilding it for Windows"
  rm -rf .venv
fi
if [ ! -x "$VPY" ]; then
  echo "  Creating backend/.venv …"
  if [ -x "$PY" ]; then "$PY" -m venv .venv; else $PY -m venv .venv; fi || fail "Could not create backend/.venv"
fi
"$VPY" -m pip install -q --disable-pip-version-check --upgrade pip >/dev/null 2>&1 || true
"$VPY" -m pip install -q --disable-pip-version-check -r requirements.txt \
  || fail "pip could not install backend/requirements.txt (check your internet connection or proxy)"
ok "requirements.txt installed"
if $VOICE; then
  echo "  Installing Pocket TTS (large download, a few minutes) …"
  if "$VPY" -m pip install -q --disable-pip-version-check -r requirements-voice.txt; then ok "Pocket TTS installed"
  else warn "Pocket TTS failed to install; the interviewer will use Windows' own voice"; fi
elif "$VPY" -c 'import pocket_tts' >/dev/null 2>&1; then ok "Pocket TTS installed"
else warn "Interviewer uses Windows' own voice (for the natural voice: bash windows.sh --voice)"; fi

if $RUN_TESTS; then
  say "Backend tests (offline, no API keys)"
  AUTH_ENABLED=false SEED_DEMO_ACCOUNTS=false DEFAULT_PROVIDER=heuristic EMBEDDINGS_BACKEND=hashed \
  OPENROUTER_API_KEY= GROQ_API_KEY= GEMINI_API_KEY= API_TOKEN= PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 \
    "$VPY" -m pytest -q -p pytest_asyncio.plugin -p no:cacheprovider || fail "Some backend tests failed (see above)"
  ok "All backend tests passed"
fi

# =============================================================== 5. frontend
say "Frontend packages"
cd "$ROOT/frontend" || fail "frontend/ folder not found"
install_frontend() { if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi; }
if [ -d node_modules ] && ! node -e "require('rollup'); require('esbuild').transformSync('1')" >/dev/null 2>&1; then
  warn "frontend/node_modules was installed on another OS or CPU; reinstalling it for Windows"
  rm -rf node_modules
fi
if [ ! -d node_modules ]; then
  echo "  Installing frontend packages …"
  install_frontend || fail "npm install failed (check your internet connection or proxy)"
fi
ok "node_modules ready"

if ! $START; then say "Installed. Start the app with: bash windows.sh"; exit 0; fi

# =============================================================== 6. run
# Windows PIDs listening on a TCP port (Git Bash has no lsof; netstat's "LISTENING" is translated on non-English Windows).
port_pids() {
  powershell.exe -NoProfile -Command "Get-NetTCPConnection -LocalPort $1 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique" 2>/dev/null | tr -d '\r'
}
free_port() {
  local pid
  for pid in $(port_pids "$1"); do
    [ "$pid" = 0 ] && continue
    taskkill //PID "$pid" //T //F >/dev/null 2>&1
  done
}

for port in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  if [ -n "$(port_pids "$port")" ]; then warn "Port $port is in use; stopping the old process"; free_port "$port"; sleep 1; fi
  [ -z "$(port_pids "$port")" ] || fail "Port $port is still in use by another program. Close it and run this again."
done

PIDS=()
cleanup() {
  trap - INT TERM EXIT
  echo
  say "Stopping RecruiMate…"
  for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null; done
  # kill does not reach the Windows child processes (node, python); stop them by port.
  free_port "$BACKEND_PORT"; free_port "$FRONTEND_PORT"
  wait 2>/dev/null
}
trap cleanup INT TERM EXIT

say "Starting backend on :${BACKEND_PORT}"
cd "$ROOT/backend" || exit 1
"$VPY" -m uvicorn app.main:app --host 127.0.0.1 --port "$BACKEND_PORT" &
PIDS+=($!)

say "Starting frontend on :${FRONTEND_PORT}"
cd "$ROOT/frontend" || exit 1
npm run dev -- --port "$FRONTEND_PORT" --strictPort &
PIDS+=($!)

wait_for "http://127.0.0.1:${BACKEND_PORT}/api/health" "Backend" 120 || fail "Backend did not start within 2 minutes (see the log above)"
wait_for "$URL" "Frontend" 120 || fail "Frontend did not start within 2 minutes (see the log above)"
curl -fs -X POST "http://127.0.0.1:${BACKEND_PORT}/api/voice/warmup" >/dev/null 2>&1 || true

say "RecruiMate is running at ${URL}"
open_browser "$URL"
say "Press Ctrl+C to stop."
wait
