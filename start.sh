#!/bin/bash
# ──────────────────────────────────────────────────────────
#  ProjectInspector — Start script
#  Usage: bash start.sh
# ──────────────────────────────────────────────────────────

PROJECT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$PROJECT/backend"
FRONTEND="$PROJECT/frontend"

echo ""
echo "🔍 Starting ProjectInspector..."
echo "──────────────────────────────────"

# 1. Ollama check
if ! curl -s http://localhost:11434/api/version > /dev/null 2>&1; then
  echo "🦙 Starting Ollama..."
  ollama serve &
  sleep 4
fi
echo "✅ Ollama is running"

# 2. Kill any old processes
lsof -ti:8002 | xargs kill -9 2>/dev/null || true
lsof -ti:5175 | xargs kill -9 2>/dev/null || true
sleep 0.5

# 3. Start backend
cd "$BACKEND"
if [ -d "venv" ]; then
  source venv/bin/activate
fi
python3 -m uvicorn main:app --port 8002 --reload > /tmp/projectinspector_backend.log 2>&1 &
BACKEND_PID=$!
echo "⚡ Backend   → http://localhost:8002  (pid $BACKEND_PID)"

# 4. Start frontend
cd "$FRONTEND"
npm run dev > /tmp/projectinspector_frontend.log 2>&1 &
FRONTEND_PID=$!
echo "⚛️  Frontend  → http://localhost:5175  (pid $FRONTEND_PID)"

echo ""
echo "  Logs:  /tmp/projectinspector_backend.log"
echo "         /tmp/projectinspector_frontend.log"
echo ""
echo "  Open:  http://localhost:5175"
echo ""
echo "  Press Ctrl+C to stop everything"
echo "──────────────────────────────────"

cleanup() {
  echo ""
  echo "🛑 Stopping ProjectInspector..."
  kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
  lsof -ti:8002 | xargs kill -9 2>/dev/null || true
  lsof -ti:5175 | xargs kill -9 2>/dev/null || true
  exit 0
}
trap cleanup INT TERM

wait
