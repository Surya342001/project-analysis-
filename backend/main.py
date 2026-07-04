from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import zipfile
import tempfile
import os
import json
import io
import re
import time
import uuid
from pathlib import Path
from collections import defaultdict
import httpx

app = FastAPI(title="ProjectInspector API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5175", "http://localhost:5174"],
    allow_methods=["*"],
    allow_headers=["*"],
)

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "llama3"
UPLOAD_DIR = tempfile.gettempdir()
PROJECTS = {}
SKIPPED_DIRS = {'.git', 'node_modules', 'venv', '.venv', '__pycache__', 'dist', 'build', '.idea', '.expo', '.gradle'}

# ─── Helpers ───────────────────────────────────────────────────────────────────

def is_code_file(filename: str) -> bool:
    code_exts = {'.py', '.js', '.jsx', '.ts', '.tsx', '.java', '.cpp', '.c', '.go', 
                 '.rs', '.rb', '.php', '.sql', '.html', '.css', '.json', '.yml', '.yaml'}
    return Path(filename).suffix.lower() in code_exts

def should_skip_path(path: str) -> bool:
    return any(part in SKIPPED_DIRS for part in Path(path).parts)

def read_project_files(project_path: str, max_files=None, max_file_size=200_000) -> dict:
    """Read all code files from project."""
    files = {}
    file_count = 0
    for root, dirs, filenames in os.walk(project_path):
        # Skip common directories
        dirs[:] = [d for d in dirs if d not in SKIPPED_DIRS]

        if max_files is not None and file_count >= max_files:
            break
        
        for f in filenames:
            if max_files is not None and file_count >= max_files:
                break
            if is_code_file(f):
                filepath = os.path.join(root, f)
                try:
                    with open(filepath, 'r', encoding='utf-8', errors='ignore') as file:
                        rel_path = os.path.relpath(filepath, project_path)
                        content = file.read(max_file_size + 1)
                        if len(content) > max_file_size:
                            content = content[:max_file_size] + "\n...[file truncated for analysis]"
                        files[rel_path] = content
                        file_count += 1
                except Exception:
                    pass
    return files

def analyze_project_structure(files: dict) -> dict:
    """Analyze project structure and language distribution."""
    structure = {
        'total_files': len(files),
        'languages': defaultdict(int),
        'file_types': defaultdict(int),
        'total_lines': 0,
        'files_by_type': defaultdict(list),
    }
    
    for filepath, content in files.items():
        ext = Path(filepath).suffix.lower()
        structure['file_types'][ext] += 1
        structure['languages'][ext] += 1
        structure['total_lines'] += len(content.split('\n'))
        structure['files_by_type'][ext].append(filepath)
    
    return {
        'total_files': structure['total_files'],
        'total_lines': structure['total_lines'],
        'languages': dict(structure['languages']),
        'file_types': dict(structure['file_types']),
    }

def safe_upload_path(base_dir: str, relative_path: str) -> str:
    normalized_path = os.path.normpath(relative_path).lstrip(os.sep)
    destination = os.path.abspath(os.path.join(base_dir, normalized_path))
    base = os.path.abspath(base_dir)

    if destination != base and not destination.startswith(base + os.sep):
        raise ValueError("Invalid upload path")

    return destination

def resolve_project_path(data: dict) -> str:
    project_path = data.get("project_path")
    project_id = data.get("project_id")

    if project_id and project_id in PROJECTS:
        project_path = PROJECTS[project_id]

    if not project_path or not os.path.exists(project_path):
        raise HTTPException(status_code=400, detail="Project not found")

    return project_path

def extract_symbols(filepath: str, content: str) -> list[dict]:
    symbols = []
    ext = Path(filepath).suffix.lower()
    patterns = []

    if ext in {'.js', '.jsx', '.ts', '.tsx'}:
        patterns = [
            (r'\bexport\s+default\s+function\s+([A-Za-z_$][\w$]*)', 'function'),
            (r'\bfunction\s+([A-Za-z_$][\w$]*)\s*\(', 'function'),
            (r'\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(?[^=]*?\)?\s*=>', 'function'),
            (r'\bclass\s+([A-Za-z_$][\w$]*)', 'class'),
        ]
    elif ext == '.py':
        patterns = [(r'^\s*def\s+([A-Za-z_][\w]*)\s*\(', 'function'), (r'^\s*class\s+([A-Za-z_][\w]*)', 'class')]
    elif ext in {'.java', '.cpp', '.c', '.go', '.rs', '.rb', '.php'}:
        patterns = [
            (r'\bclass\s+([A-Za-z_][\w]*)', 'class'),
            (r'\b(?:function|func|fn)\s+([A-Za-z_][\w]*)\s*\(', 'function'),
            (r'\b(?:public|private|protected|static|async|void|int|String|boolean|double|float)\s+[\w<>\[\]]+\s+([A-Za-z_][\w]*)\s*\(', 'function'),
        ]

    lines = content.splitlines()
    for line_number, line in enumerate(lines, start=1):
        for pattern, kind in patterns:
            match = re.search(pattern, line)
            if match:
                name = match.group(1)
                if len(symbols) < 30:
                    symbols.append({"name": name, "kind": kind, "line": line_number})

    if ext in {'.jsx', '.tsx'} and not any(s['kind'] == 'component' for s in symbols):
        component = Path(filepath).stem
        if component and component[0].isupper():
            symbols.insert(0, {"name": component, "kind": "component", "line": 1})

    return symbols

def tokenize(text: str) -> list[str]:
    return [token.lower() for token in re.findall(r'[A-Za-z0-9_]+', text) if len(token) > 2]

def score_feature_matches(query: str, files: dict, limit=8) -> list[dict]:
    tokens = tokenize(query)
    scored = []

    for filepath, content in files.items():
        symbols = extract_symbols(filepath, content)
        haystack = f"{filepath}\n{' '.join(symbol['name'] for symbol in symbols)}\n{content[:6000]}".lower()
        score = sum(haystack.count(token) for token in tokens)

        if score == 0 and tokens:
            continue

        lines = content.splitlines()
        excerpts = []
        for index, line in enumerate(lines):
            lowered = line.lower()
            if any(token in lowered for token in tokens):
                start = max(index - 2, 0)
                end = min(index + 3, len(lines))
                excerpts.append({
                    "line": index + 1,
                    "text": "\n".join(lines[start:end])[:1200],
                })
            if len(excerpts) >= 3:
                break

        scored.append({
            "file": filepath,
            "score": score,
            "symbols": symbols[:12],
            "excerpts": excerpts,
            "preview": content[:2000],
        })

    scored.sort(key=lambda item: item["score"], reverse=True)
    return scored[:limit]

def build_project_graph(project_path: str) -> dict:
    files = read_project_files(project_path, max_files=None, max_file_size=40_000)
    nodes = []
    links = []
    seen_nodes = set()
    seen_links = set()
    directory_count = defaultdict(int)

    def add_node(node_id: str, label: str, kind: str, group: str, **extra):
        if node_id in seen_nodes:
            return
        seen_nodes.add(node_id)
        nodes.append({"id": node_id, "label": label, "kind": kind, "group": group, **extra})

    def add_link(source: str, target: str, kind="contains"):
        link_id = (source, target, kind)
        if link_id in seen_links or source == target:
            return
        seen_links.add(link_id)
        links.append({"source": source, "target": target, "kind": kind})

    add_node("project", Path(project_path).name or "Uploaded Project", "root", "project", size=14)

    sorted_files = sorted(
        files.items(),
        key=lambda item: (
            0 if any(part in item[0].lower() for part in ['app', 'main', 'index', 'router', 'screen', 'page']) else 1,
            item[0].count('/'),
            item[0],
        )
    )

    max_file_nodes = 260
    max_symbol_nodes = 420
    symbol_count = 0
    file_nodes_added = 0

    for filepath, content in sorted_files:
        parts = filepath.split('/')
        parent_id = "project"
        current_path = ""

        for part in parts[:-1][:4]:
            current_path = f"{current_path}/{part}" if current_path else part
            directory_id = f"dir:{current_path}"
            directory_count[current_path] += 1
            add_node(directory_id, part, "directory", "directory", path=current_path, size=8)
            add_link(parent_id, directory_id)
            parent_id = directory_id

        if file_nodes_added >= max_file_nodes:
            continue

        file_id = f"file:{filepath}"
        ext = Path(filepath).suffix.lower() or "file"
        line_count = len(content.splitlines())
        add_node(file_id, parts[-1], "file", ext, path=filepath, lines=line_count, size=min(10, 4 + line_count / 200))
        add_link(parent_id, file_id)
        file_nodes_added += 1

        symbols = extract_symbols(filepath, content)
        for symbol in symbols[:5]:
            if symbol_count >= max_symbol_nodes:
                break
            symbol_id = f"symbol:{filepath}:{symbol['name']}:{symbol['line']}"
            add_node(symbol_id, symbol['name'], symbol['kind'], symbol['kind'], path=filepath, line=symbol['line'], size=4)
            add_link(file_id, symbol_id, "defines")
            symbol_count += 1

        imports = re.findall(r'(?:from\s+[\'\"]([^\'\"]+)[\'\"]|import\s+[^\n]*?from\s+[\'\"]([^\'\"]+)[\'\"]|require\([\'\"]([^\'\"]+)[\'\"]\))', content[:12000])
        import_names = {next((value for value in match if value), '') for match in imports}
        for import_name in list(import_names)[:6]:
            if import_name.startswith('.'):
                target_hint = str(Path(filepath).parent.joinpath(import_name).as_posix()).replace('../', '')
                target = next((path for path in files if path.startswith(target_hint) or path.startswith(target_hint.strip('./'))), None)
                if target and f"file:{target}" in seen_nodes:
                    add_link(file_id, f"file:{target}", "imports")

    return {
        "nodes": nodes,
        "links": links,
        "stats": {
            "filesIndexed": len(files),
            "fileNodes": file_nodes_added,
            "symbolNodes": symbol_count,
            "hiddenFiles": max(len(files) - file_nodes_added, 0),
        },
    }

async def generate_ollama_text(prompt: str, system: str = "", temperature=0.3) -> str:
    full_prompt = f"{system}\n\n{prompt}" if system else prompt
    async with httpx.AsyncClient(timeout=240.0) as client:
        response = await client.post(
            OLLAMA_URL,
            json={"model": MODEL, "prompt": full_prompt, "stream": False, "temperature": temperature},
        )
        response.raise_for_status()
        return response.json().get("response", "")

def extract_json_object(text: str) -> dict:
    try:
        return json.loads(text)
    except Exception:
        pass

    match = re.search(r'\{[\s\S]*\}', text)
    if not match:
        raise ValueError("AI did not return JSON")
    return json.loads(match.group(0))

async def stream_ollama(prompt: str, system: str = ""):
    full_prompt = f"{system}\n\n{prompt}" if system else prompt

    async def generate():
        try:
            async with httpx.AsyncClient(timeout=180.0) as client:
                async with client.stream(
                    "POST",
                    OLLAMA_URL,
                    json={"model": MODEL, "prompt": full_prompt, "stream": True, "temperature": 0.7},
                ) as response:
                    async for line in response.aiter_lines():
                        if line:
                            try:
                                data = json.loads(line)
                                if not data.get("done") and "response" in data:
                                    yield f"data: {json.dumps({'text': data['response']})}\n\n"
                            except Exception:
                                pass
        except Exception as e:
            yield f"data: {json.dumps({'text': f'[Error: {str(e)}]'})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")

# ─── Endpoints ─────────────────────────────────────────────────────────────────

@app.post("/api/upload")
async def upload_project(request: Request):
    """Upload project folder or ZIP file."""
    try:
        form = await request.form(max_files=float("inf"), max_fields=float("inf"))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not read upload: {str(e)}")

    files = [
        value
        for key, value in form.multi_items()
        if key == "files" and getattr(value, "filename", None)
    ]

    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    
    try:
        # Check if it's a single ZIP file
        if len(files) == 1 and files[0].filename.endswith('.zip'):
            file = files[0]
            project_dir = tempfile.mkdtemp(prefix="projectinspector_")
            
            zip_path = safe_upload_path(project_dir, file.filename)
            with open(zip_path, 'wb') as f:
                content = await file.read()
                f.write(content)
            
            with zipfile.ZipFile(zip_path, 'r') as z:
                for member in z.infolist():
                    if member.is_dir():
                        continue
                    destination = safe_upload_path(project_dir, member.filename)
                    os.makedirs(os.path.dirname(destination), exist_ok=True)
                    with z.open(member) as source, open(destination, 'wb') as target:
                        target.write(source.read())
            
            os.remove(zip_path)
        else:
            # Handle folder upload (multiple files with paths)
            project_dir = tempfile.mkdtemp(prefix="projectinspector_")
            
            for file in files:
                if file.filename:
                    # Preserve folder structure from webkitRelativePath
                    filepath = safe_upload_path(project_dir, file.filename)
                    os.makedirs(os.path.dirname(filepath), exist_ok=True)
                    
                    with open(filepath, 'wb') as f:
                        content = await file.read()
                        f.write(content)
        
        files_dict = read_project_files(project_dir)
        structure = analyze_project_structure(files_dict)
        project_id = str(uuid.uuid4())
        PROJECTS[project_id] = project_dir
        
        return {
            "project_id": project_id,
            "project_path": project_dir,
            "structure": structure,
            "uploaded_file_count": len(files),
            "file_count": len(files_dict),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")


@app.post("/api/analyze")
async def analyze_project(data: dict):
    """Full project analysis: bugs, flow, summary."""
    project_path = data.get("project_path", "")
    if not os.path.exists(project_path):
        raise HTTPException(status_code=400, detail="Project not found")
    
    files = read_project_files(project_path, max_files=120)
    
    # Summarize key files
    code_summary = "\n\n".join([
        f"=== {path} ===\n{content[:800]}" 
        for path, content in list(files.items())[:10]
    ])
    
    prompt = f"""Analyze this project comprehensively:

PROJECT FILES:
{code_summary}

Provide:
1. **PROJECT OVERVIEW**: What does this project do?
2. **ARCHITECTURE**: Main components and how they interact
3. **POTENTIAL BUGS**: Any obvious bugs, security issues, or problems
4. **CODE QUALITY**: Issues with style, patterns, or best practices
5. **RECOMMENDATIONS**: How to improve it

Be thorough, technical, and specific."""
    
    system = (
        "You are an expert code reviewer and architect. Analyze projects deeply. "
        "Be specific, find real issues, provide actionable advice."
    )
    
    return await stream_ollama(prompt, system)


@app.post("/api/flow-diagram")
async def generate_flow_diagram(data: dict):
    """Generate Mermaid flow diagram."""
    project_path = data.get("project_path", "")
    if not os.path.exists(project_path):
        raise HTTPException(status_code=400, detail="Project not found")
    
    files = read_project_files(project_path, max_files=5)
    code_summary = "\n\n".join([f"=== {path} ===\n{content[:500]}" for path, content in files.items()])
    
    prompt = f"""Based on this project code:

{code_summary}

Generate a Mermaid diagram showing:
1. Main components/modules
2. Data flow between them
3. Key functions/services
4. External dependencies

Return ONLY valid Mermaid syntax (graph TD or flowchart LR). Start with "graph TD" or "flowchart LR".
Make it clear and professional."""
    
    system = "You are an expert at creating architecture diagrams. Generate valid Mermaid syntax only."
    
    return await stream_ollama(prompt, system)


@app.post("/api/project-graph")
async def project_graph(data: dict):
    """Generate deterministic graph data for the animated 3D renderer."""
    project_path = resolve_project_path(data)
    return build_project_graph(project_path)


@app.post("/api/feature-explain")
async def feature_explain(data: dict):
    """Explain how a feature is implemented and identify files/functions."""
    project_path = resolve_project_path(data)
    question = (data.get("question") or "").strip()

    if not question:
        raise HTTPException(status_code=400, detail="Question is required")

    files = read_project_files(project_path, max_files=None, max_file_size=80_000)
    matches = score_feature_matches(question, files, limit=10)

    if not matches:
        return {
            "answer": "I could not find strong matches for that feature in the indexed project files. Try using a screen name, API route, component name, or keyword from the feature.",
            "matches": [],
            "steps": ["Indexed project files", "Searched for feature keywords", "No confident matches found"],
        }

    context = "\n\n".join(
        f"FILE: {match['file']}\nSYMBOLS: {', '.join(s['name'] for s in match['symbols'][:8])}\nSNIPPET:\n{match['preview'][:1800]}"
        for match in matches[:6]
    )

    prompt = f"""User question: {question}

Relevant code candidates:
{context}

Explain how this feature is implemented. Be specific:
- mention exact files/pages
- mention important functions/components/classes
- describe the data/control flow
- point out where to modify the behavior

Keep the answer practical and direct."""

    system = "You are a senior engineer explaining an unfamiliar codebase. Ground every claim in the provided files and functions."
    answer = await generate_ollama_text(prompt, system)

    return {
        "answer": answer,
        "matches": [
            {
                "file": match["file"],
                "score": match["score"],
                "symbols": match["symbols"],
                "excerpts": match["excerpts"],
            }
            for match in matches
        ],
        "steps": ["Indexed project files", "Ranked files and symbols", "Asked local AI to explain the feature", "Prepared file/function references"],
    }


@app.post("/api/modify-project")
async def modify_project(data: dict):
    """Modify the uploaded project copy using the local AI model."""
    project_path = resolve_project_path(data)
    instruction = (data.get("instruction") or "").strip()

    if not instruction:
        raise HTTPException(status_code=400, detail="Modification instruction is required")

    files = read_project_files(project_path, max_files=None, max_file_size=120_000)
    matches = score_feature_matches(instruction, files, limit=6)

    if not matches:
        raise HTTPException(status_code=400, detail="Could not find files related to that change. Try mentioning the screen, route, component, or function name.")

    editable_context = "\n\n".join(
        f"FILE: {match['file']}\nCONTENT:\n{files[match['file']][:9000]}"
        for match in matches[:4]
    )

    prompt = f"""You are modifying an uploaded project copy.

User change request:
{instruction}

Only edit files shown below. Return STRICT JSON only, no markdown, in this shape:
{{
  "summary": "short summary",
  "changes": [
    {{"file": "relative/path.ext", "reason": "why changed", "new_content": "complete new file content"}}
  ]
}}

Rules:
- Include complete new_content for every changed file.
- Do not invent file paths outside the provided FILE blocks.
- Keep changes minimal and focused.

Editable files:
{editable_context}"""

    system = "You are an expert coding agent. Return valid JSON only."
    raw_response = await generate_ollama_text(prompt, system, temperature=0.15)

    try:
        parsed = extract_json_object(raw_response)
    except Exception as e:
        return {
            "status": "needs_review",
            "summary": "The AI produced a modification plan, but it was not valid JSON, so no files were changed.",
            "raw_response": raw_response,
            "error": str(e),
            "matches": [{"file": match["file"], "symbols": match["symbols"]} for match in matches],
        }

    allowed_files = {match["file"] for match in matches}
    changed_files = []

    for change in parsed.get("changes", [])[:6]:
        relative_file = change.get("file")
        new_content = change.get("new_content")
        reason = change.get("reason", "Updated by AI agent")

        if not relative_file or relative_file not in allowed_files or not isinstance(new_content, str):
            continue

        destination = safe_upload_path(project_path, relative_file)
        with open(destination, "w", encoding="utf-8") as file:
            file.write(new_content)
        changed_files.append({"file": relative_file, "reason": reason})

    if not changed_files:
        return {
            "status": "needs_review",
            "summary": parsed.get("summary", "No valid editable changes were returned."),
            "raw_response": raw_response,
            "matches": [{"file": match["file"], "symbols": match["symbols"]} for match in matches],
        }

    return {
        "status": "applied",
        "summary": parsed.get("summary", "Applied requested change to uploaded project copy."),
        "changed_files": changed_files,
        "matches": [{"file": match["file"], "symbols": match["symbols"]} for match in matches],
        "export_available": True,
    }


@app.post("/api/export-project")
async def export_project(data: dict):
    """Export the current uploaded project copy as a ZIP."""
    project_path = resolve_project_path(data)
    buffer = io.BytesIO()

    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for root, dirs, filenames in os.walk(project_path):
            dirs[:] = [d for d in dirs if d not in SKIPPED_DIRS]
            for filename in filenames:
                filepath = os.path.join(root, filename)
                relative = os.path.relpath(filepath, project_path)
                if should_skip_path(relative):
                    continue
                archive.write(filepath, relative)

    buffer.seek(0)
    headers = {"Content-Disposition": f"attachment; filename=projectinspector-export-{int(time.time())}.zip"}
    return StreamingResponse(buffer, media_type="application/zip", headers=headers)


@app.post("/api/bug-report")
async def generate_bug_report(data: dict):
    """Detailed bug & vulnerability report."""
    project_path = data.get("project_path", "")
    if not os.path.exists(project_path):
        raise HTTPException(status_code=400, detail="Project not found")
    
    files = read_project_files(project_path, max_files=15)
    code_summary = "\n\n".join([f"=== {path} ===\n{content[:600]}" for path, content in files.items()])
    
    prompt = f"""Perform a security and bug audit of this code:

{code_summary}

Report:
1. **CRITICAL BUGS**: Memory leaks, null pointer dereferences, race conditions
2. **SECURITY ISSUES**: SQL injection, XSS, authentication, authorization flaws
3. **PERFORMANCE**: Inefficient algorithms, N+1 queries, resource leaks
4. **CODE SMELLS**: Duplicated code, long methods, tight coupling
5. **MISSING TESTS**: Areas that should have tests
6. **DEPENDENCY ISSUES**: Outdated or vulnerable packages

Format as a structured bug report with severity levels (CRITICAL, HIGH, MEDIUM, LOW)."""
    
    system = (
        "You are a security expert and code auditor. Find REAL bugs and vulnerabilities. "
        "Be thorough, specific, and actionable. Include file names and line number estimates."
    )
    
    return await stream_ollama(prompt, system)


@app.post("/api/debug-snippet")
async def debug_code_snippet(data: dict):
    """Debug a specific code snippet."""
    code = data.get("code", "")
    language = data.get("language", "unknown")
    
    prompt = f"""Debug this {language} code and explain all issues:

```{language}
{code}
```

Provide:
1. What's wrong
2. Why it's a problem
3. Fixed version
4. Explanation"""
    
    system = "You are a debugging expert. Find all issues in the code provided."
    
    return await stream_ollama(prompt, system)


@app.get("/api/health")
async def health():
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            r = await client.get("http://localhost:11434/api/version")
            return {"status": "ok", "ollama": r.json(), "model": MODEL}
    except Exception as e:
        return {"status": "degraded", "error": str(e)}
