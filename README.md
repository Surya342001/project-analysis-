# 🔍 ProjectInspector

**AI-Powered Code Analysis & Debugging Tool**

Upload any project folder or ZIP and get instant:
- 🐛 **Bug Reports** — Security issues, vulnerabilities, code smells, performance problems
- 🧠 **Readable 3D Architecture Maps** — Layered animated project diagrams with files, folders, and functions
- 🔬 **Full Analysis** — Architecture overview, components, recommendations
- 🤖 **Feature Agent** — Ask how a feature works, see files/functions, and modify the uploaded project copy

## 🚀 Quick Start

```bash
# Setup (first time only)
bash setup.sh

# Start
bash start.sh

# Open browser
http://localhost:5175
```

## 📋 Features

| Feature | What it does |
|---------|-------------|
| **Upload Project** | Drag & drop a folder or ZIP file of your project |
| **Project Analysis** | AI reviews the entire project, identifies architecture, patterns, issues |
| **Bug Report** | Detailed security audit, performance issues, code quality problems |
| **3D Graph** | Animated readable architecture map showing folders, files, pages, functions, and components |
| **Feature Agent** | Explains how a feature is implemented and can modify the uploaded project copy |

## 📁 Supported File Types

- `.py` — Python
- `.js`, `.jsx` — JavaScript & React
- `.ts`, `.tsx` — TypeScript
- `.java` — Java
- `.cpp`, `.c` — C++
- `.go` — Go
- `.rs` — Rust
- `.rb` — Ruby
- `.php` — PHP
- `.sql` — SQL
- `.html`, `.css` — Web
- `.json`, `.yml` — Config

## 🎯 How to Use

1. **Open ProjectInspector** → http://localhost:5175

2. **Upload a project folder** — Drag & drop a folder directly or click to select one

3. **Choose analysis type:**
   - 🔍 **Analysis** — Full project review
   - 🐛 **Bug Report** — Security & quality audit
   - 🧠 **3D Graph** — Readable animated architecture map
   - 🤖 **Feature Agent** — Ask about features or request code changes

4. **Get results** — Stream of AI insights in real-time

5. **Download changes** — If the Feature Agent modifies the uploaded copy, export it as a ZIP

## 🔧 Tech Stack

- **Backend:** FastAPI + Ollama (local LLM)
- **Frontend:** React + Vite + Tailwind
- **Port 8002:** API server
- **Port 5175:** Web UI

## 🛠️ Architecture

```
ProjectInspector/
├── backend/
│   ├── main.py          # FastAPI endpoints for analysis
│   ├── requirements.txt  # Python dependencies
│   └── venv/           # Virtual environment
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Main app
│   │   ├── components/
│   │   │   ├── Header.jsx
│   │   │   ├── FileUploader.jsx
│   │   │   ├── ProjectAnalyzer.jsx
│   │   │   ├── BugReport.jsx
│   │   │   └── FlowDiagram.jsx
│   │   └── utils/
│   │       └── stream.js        # SSE streaming
│   ├── index.html
│   └── package.json
├── setup.sh
├── start.sh
└── README.md
```

## 📊 Analysis Features

### Project Analysis
- Project overview & purpose
- Architecture & components
- Potential bugs & security issues
- Code quality assessment
- Recommendations

### Bug Report
- **CRITICAL** bugs (memory leaks, null pointers)
- **Security** issues (SQL injection, XSS, auth flaws)
- **Performance** problems (N+1 queries, inefficiencies)
- **Code smells** (duplication, tight coupling)
- **Missing tests**
- **Dependency issues**

### Flow Diagram
- Component relationships
- Data flow visualization
- Service interactions
- Architecture overview

## 🎨 UI Highlights

- **Dark theme** with pink/cyan gradients
- **Real-time streaming** — AI insights appear character-by-character
- **Syntax highlighting** for code & Mermaid diagrams
- **Responsive design** — Works on desktop & tablets
- **Fast** — Vite hot reload dev server

## 🚨 Troubleshooting

**Backend won't start?**
```bash
cd backend && source venv/bin/activate && pip install -r requirements.txt
```

**Port already in use?**
```bash
lsof -ti:8002 | xargs kill -9   # Kill backend
lsof -ti:5175 | xargs kill -9   # Kill frontend
```

**Ollama not running?**
```bash
ollama serve
# In another terminal:
bash start.sh
```

## 📝 Example Workflow

1. Take any buggy project → `zip -r project.zip my-code`
2. Upload to ProjectInspector
3. Get instant bug report with severity levels
4. View architecture as Mermaid diagram
5. See recommendations to improve code quality

---

**Built with ❤️ using FastAPI, React, Ollama, and a touch of AI magic**

# project-analysis-
