#!/usr/bin/env bash
# RecruiMate: one-step setup check for anyone who has just downloaded the project.
#
#   ./test.sh          check tools, install what is missing, run every test, smoke-test the server
#   ./test.sh --run    the same, then start the app and open it in the browser (./r.sh)
#   ./test.sh --help   show this help
#
# It needs no API keys and no internet after the packages are installed: the tests run in offline
# (heuristic) mode. It never touches your real database: the smoke test uses a temporary one.
#
# Edge cases it handles:
#   • Python older than 3.10 or missing, Node older than 18 or missing → clear message and stop
#   • No backend/.venv yet → creates it and installs backend/requirements.txt
#   • No .env yet → copies .env.example (works offline with no keys)
#   • frontend/node_modules missing, or copied from another OS/CPU (macOS ↔ Linux, Intel ↔ ARM)
#     so the native build tools do not load → reinstalls them
#   • Ports 8000/5173 busy → the smoke test picks a free port instead
#   • Pocket TTS not installed → reported, not an error (the computer's own voice is used)
#   • A step fails → the remaining steps still run and the summary shows exactly what failed
#   • Paths with spaces → every path is quoted
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_AFTER=false
for arg in "$@"; do
  case "$arg" in
    --run) RUN_AFTER=true ;;
    -h|--help) sed -n '2,23p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)"; exit 2 ;;
  esac
done

if [ -t 1 ]; then B=$'\033[1m'; G=$'\033[32m'; R=$'\033[31m'; Y=$'\033[33m'; D=$'\033[2m'; N=$'\033[0m'; else B=; G=; R=; Y=; D=; N=; fi
step() { printf '\n%s▸ %s%s\n' "$B" "$*" "$N"; }
ok() { printf '  %s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '  %s!%s %s\n' "$Y" "$N" "$*"; }
bad() { printf '  %s✗%s %s\n' "$R" "$N" "$*"; }

RESULTS=()
record() { RESULTS+=("$1|$2"); }   # name|pass/fail/skip

# version_ge 3.12.1 3.10  → true when the first version is at least the second (major.minor)
version_ge() {
  awk -v a="$1" -v b="$2" 'BEGIN { split(a, x, "."); split(b, y, ".");
    if (x[1] + 0 != y[1] + 0) exit !(x[1] + 0 > y[1] + 0); exit !(x[2] + 0 >= y[2] + 0) }'
}

# ---------------------------------------------------------------- 1. tools
step "Checking tools"
PY=""
for cand in python3.13 python3.12 python3.11 python3.10 python3 python; do
  if command -v "$cand" >/dev/null 2>&1; then
    v=$("$cand" -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null) || continue
    if version_ge "$v" "3.10"; then PY="$cand"; ok "Python $v ($cand)"; break; fi
  fi
done
if [ -z "$PY" ]; then
  bad "Python 3.10 or newer is required. Install it from https://www.python.org/downloads/ and run ./test.sh again."
  exit 1
fi
if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  nv=$(node -v | sed 's/^v//')
  if version_ge "$nv" "18.0"; then ok "Node $nv, npm $(npm -v)"; else bad "Node $nv is too old; install Node 18 or newer from https://nodejs.org"; exit 1; fi
else
  bad "Node.js and npm are required. Install Node 18 or newer from https://nodejs.org and run ./test.sh again."
  exit 1
fi
command -v curl >/dev/null 2>&1 && ok "curl" || warn "curl not found: the server smoke test will be skipped"

# ---------------------------------------------------------------- 2. settings
step "Settings"
if [ -f "$ROOT/.env" ]; then
  ok ".env found"
else
  cp "$ROOT/.env.example" "$ROOT/.env" && ok "Created .env from .env.example (offline mode, no keys needed)"
fi

# ---------------------------------------------------------------- 3. backend packages
step "Backend packages"
cd "$ROOT/backend" || exit 1
VPY="$ROOT/backend/.venv/bin/python"
if [ ! -x "$VPY" ]; then
  echo "  Creating backend/.venv …"
  "$PY" -m venv .venv || { bad "Could not create a virtual environment (on Debian/Ubuntu: sudo apt install python3-venv)"; exit 1; }
fi
if "$VPY" -m pip install -q --disable-pip-version-check -r requirements.txt; then
  ok "requirements.txt installed"
  record "Backend packages" pass
else
  bad "pip could not install requirements.txt (check your internet connection or proxy)"
  record "Backend packages" fail
fi
if "$VPY" -c 'import pocket_tts' >/dev/null 2>&1; then
  ok "Pocket TTS installed: the interviewer uses the local Pocket TTS voice"
else
  warn "Pocket TTS not installed: the interviewer uses this computer's own voice (optional: pip install -r backend/requirements-voice.txt)"
fi

# ---------------------------------------------------------------- 4. backend tests
step "Backend tests (offline, no API keys)"
if AUTH_ENABLED=false SEED_DEMO_ACCOUNTS=false DEFAULT_PROVIDER=heuristic EMBEDDINGS_BACKEND=hashed \
   OPENROUTER_API_KEY= GROQ_API_KEY= GEMINI_API_KEY= API_TOKEN= PYTEST_DISABLE_PLUGIN_AUTOLOAD=1 \
   "$VPY" -m pytest -q -p pytest_asyncio.plugin -p no:cacheprovider 2>&1 | tail -n 15; [ "${PIPESTATUS[0]}" -eq 0 ]; then
  ok "All backend tests passed"
  record "Backend tests" pass
else
  bad "Some backend tests failed (see the output above)"
  record "Backend tests" fail
fi

# ---------------------------------------------------------------- 5. frontend packages + build
step "Frontend packages and build"
cd "$ROOT/frontend" || exit 1
install_frontend() {
  if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
}
if [ ! -d node_modules ]; then
  echo "  Installing frontend packages …"
  install_frontend >/dev/null 2>&1 || install_frontend
elif ! node -e "require('rollup'); require('esbuild').transformSync('1')" >/dev/null 2>&1; then
  warn "node_modules was installed on a different OS or CPU; reinstalling it for this machine"
  rm -rf node_modules
  install_frontend >/dev/null 2>&1 || install_frontend
fi
BUILD_DIR="$(mktemp -d 2>/dev/null || echo /tmp/recruimate-build-$$)"
if npx vite build --outDir "$BUILD_DIR" --emptyOutDir >/tmp/recruimate-build.log 2>&1; then
  ok "Frontend builds"
  record "Frontend build" pass
else
  tail -n 20 /tmp/recruimate-build.log
  bad "Frontend build failed (see the output above)"
  record "Frontend build" fail
fi
rm -rf "$BUILD_DIR"

# ---------------------------------------------------------------- 6. server smoke test
step "Server smoke test (temporary database)"
if ! command -v curl >/dev/null 2>&1; then
  warn "Skipped: curl is not installed"
  record "Server smoke test" skip
else
  PORT=$("$VPY" -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1]); s.close()')
  TMPDB="$(mktemp -d 2>/dev/null || echo /tmp/recruimate-smoke-$$)"
  mkdir -p "$TMPDB/uploads"
  cd "$ROOT/backend" || exit 1
  DATABASE_URL="sqlite:///$TMPDB/smoke.db" UPLOAD_DIR="$TMPDB/uploads" SEED_DEMO_ACCOUNTS=false AUTH_ENABLED=false \
    DEFAULT_PROVIDER=heuristic EMBEDDINGS_BACKEND=hashed TTS_ENGINE=browser \
    "$VPY" -m uvicorn app.main:app --host 127.0.0.1 --port "$PORT" >"$TMPDB/server.log" 2>&1 &
  SERVER=$!
  up=false
  for _ in $(seq 1 40); do curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && { up=true; break; }; sleep 0.5; done
  if $up; then
    ok "Server starts and answers /api/health"
    voices=$(curl -fs "http://127.0.0.1:$PORT/api/voice/voices" || true)
    case "$voices" in *'"engine"'*) ok "Voice settings endpoint answers ($voices)";; *) warn "Voice endpoint did not answer";; esac
    record "Server smoke test" pass
  else
    tail -n 20 "$TMPDB/server.log"
    bad "Server did not start (see the log above)"
    record "Server smoke test" fail
  fi
  kill "$SERVER" 2>/dev/null; wait "$SERVER" 2>/dev/null
  rm -rf "$TMPDB"
fi

# ---------------------------------------------------------------- summary
step "Summary"
failed=0
for r in "${RESULTS[@]}"; do
  name=${r%%|*}; status=${r##*|}
  case "$status" in
    pass) ok "$name" ;;
    skip) warn "$name (skipped)" ;;
    *) bad "$name"; failed=1 ;;
  esac
done
echo
if [ "$failed" -eq 0 ]; then
  printf '%sEverything works.%s Start the app with %s./r.sh%s and open http://localhost:5173\n' "$G$B" "$N" "$B" "$N"
  if $RUN_AFTER; then exec "$ROOT/r.sh"; fi
else
  printf '%sSome checks failed.%s See "Troubleshooting" in README.md.\n' "$R$B" "$N"
  exit 1
fi
