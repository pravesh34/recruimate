#!/usr/bin/env bash
# Run RecruiMate locally and open it in Chrome.
#   ./r.sh        start the backend (:8000) and the frontend (:5173), then open the app
#   Ctrl+C        stop both
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_PORT=8000
FRONTEND_PORT=5173
URL="http://localhost:${FRONTEND_PORT}"

say() { printf '\033[1;34m▸ %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m✗ %s\033[0m\n' "$*"; exit 1; }

PIDS=()
cleanup() {
  trap - INT TERM EXIT
  echo
  say "Stopping RecruiMate…"
  for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null; done
  wait 2>/dev/null
}
trap cleanup INT TERM EXIT

# A previous run that was not stopped cleanly still holds the ports: free them.
for port in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  busy=$(lsof -ti "tcp:${port}" -sTCP:LISTEN 2>/dev/null || true)
  if [ -n "$busy" ]; then
    say "Port ${port} is in use; stopping the old process (${busy//$'\n'/ })."
    kill $busy 2>/dev/null
    sleep 1
  fi
done

# ---- backend
cd "$ROOT/backend" || fail "backend/ folder not found"
if [ ! -x .venv/bin/python ]; then
  say "First run: creating backend/.venv and installing Python packages…"
  python3 -m venv .venv || fail "python3 -m venv failed"
  .venv/bin/pip install -q -r requirements.txt || fail "pip install failed"
fi
say "Starting backend on :${BACKEND_PORT}"
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port "$BACKEND_PORT" &
PIDS+=($!)

# ---- frontend
cd "$ROOT/frontend" || fail "frontend/ folder not found"
if [ ! -d node_modules ]; then
  say "First run: installing frontend packages…"
  npm install --no-audit --no-fund || fail "npm install failed"
fi
say "Starting frontend on :${FRONTEND_PORT}"
npm run dev -- --port "$FRONTEND_PORT" --strictPort &
PIDS+=($!)

# ---- wait until both answer, then open Chrome
wait_for() {
  local url=$1 name=$2
  for _ in $(seq 1 90); do
    curl -fs "$url" >/dev/null 2>&1 && return 0
    sleep 1
  done
  fail "${name} did not start within 90 seconds (see the log above)"
}
wait_for "http://127.0.0.1:${BACKEND_PORT}/api/health" "Backend"
wait_for "$URL" "Frontend"

# Load the interviewer voice now so the first spoken line is quick.
curl -fs -X POST "http://127.0.0.1:${BACKEND_PORT}/api/voice/warmup" >/dev/null 2>&1 || true

say "RecruiMate is running at ${URL}"
open -a "Google Chrome" "$URL" 2>/dev/null || open "$URL" 2>/dev/null || xdg-open "$URL" >/dev/null 2>&1 || true
say "Press Ctrl+C to stop."

wait
