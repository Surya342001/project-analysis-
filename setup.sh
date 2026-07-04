#!/bin/bash
# ──────────────────────────────────────────────────────────
#  ProjectInspector — First-time setup
#  Run once: bash setup.sh
# ──────────────────────────────────────────────────────────
set -e

PROJECT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$PROJECT/backend"
FRONTEND="$PROJECT/frontend"

echo "🔍 ProjectInspector — Setup"
echo "──────────────────────────────"

# Backend
echo ""
echo "🐍 Setting up Python backend..."
cd "$BACKEND"
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip -q
pip install -r requirements.txt
deactivate
echo "✅ Backend ready"

# Frontend
echo ""
echo "📦 Installing frontend dependencies..."
cd "$FRONTEND"
npm install
echo "✅ Frontend ready"

echo ""
echo "──────────────────────────────"
echo "✅ Setup complete!"
echo ""
echo "   Next: bash start.sh"
echo "   Then: http://localhost:5175"
echo "──────────────────────────────"
