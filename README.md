# W-Code

**An AI-native software engineering workspace by CüS Studio.**

W-Code is a coding-focused agent workspace that helps you inspect a project, search source files, make code edits, and continue a multi-turn development task with Gemini.

## Current release: 0.4 project intelligence

- React + TypeScript coding workspace with Monaco Editor
- FastAPI backend with Gemini tool-calling
- Multi-turn chat context sent to the model
- Bounded multi-step agent loop
- Bounded project index with languages, entry points, imports, and key symbols
- Lexical relevance search to locate files before reading or editing
- Workspace tools: list, read, write, and search files
- Path traversal and sensitive-file protections
- Optional server-side access token, required automatically on Render
- Configurable backend URL for Vercel or another static host
- Responsive desktop and mobile interface
- GitHub Actions build and backend test workflow

## Local development

Requirements: Node.js 22+, Python 3.12+, and a Gemini API key.

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
```

Set your key in backend/.env:

```env
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.5-flash
W_CODE_ACCESS_TOKEN=
ALLOWED_ORIGINS=http://localhost:5173
```

Start the backend:

```bash
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Frontend

In a second terminal, from the repository root:

```bash
npm install
npm run dev
```

Vite proxies /api requests to http://127.0.0.1:8000 during local development.

## Deployment configuration

### Backend — Render

A starting Blueprint is included in render.yaml. Connect the GitHub repository to Render and create the service from the Blueprint. Configure these values in the Render service environment:

- GEMINI_API_KEY: paste the Gemini API key here. A GitHub repository secret is **not** automatically copied to Render.
- W_CODE_ACCESS_TOKEN: create a separate long random token. The API requires it on Render; enter the same token in the W-Code unlock screen.
- ALLOWED_ORIGINS: the exact deployed frontend origin, such as https://your-project.vercel.app (no trailing slash).

GEMINI_MODEL defaults to gemini-3.5-flash. You can override it if your Google AI Studio project has access to a different model.

### Frontend — Vercel

Import this repository into Vercel with the Vite framework preset. Set the build command to npm run build and output directory to dist.

Add this environment variable before building:

```env
VITE_API_BASE_URL=https://your-w-code-api.onrender.com
```

Replace the example value with the actual Render backend URL. Redeploy after changing Vercel environment variables.

## Important storage note

The included Render Blueprint uses the free service plan. Its local filesystem is temporary, so files in workspace/ can be lost when the service is replaced or restarted. Do not use this free configuration for important source code. Durable workspace storage (for example, a persistent disk or external database/object storage) must be configured before treating W-Code as a production coding environment.

## Agent safety and scope

The project index reads only supported UTF-8 text files, skips protected paths and symlinks, and is capped at 250 files, 2 MB total, and 100 KB per file. Relevance search is lightweight lexical ranking, not embeddings.\n\nW-Code currently edits text files within its assigned workspace. It does **not** execute shell commands, run tests itself, perform Git commits, or deploy user projects. The agent must not claim those operations were completed.

Read docs/OPEN_SOURCE_AGENT_FOUNDATION.md for the projects reviewed, license notes, and the next safe execution layer.

## API

- GET /api/health — service and model configuration status
- GET /api/files — list workspace files
- GET /api/index?path=. — build a safe, bounded project map
- GET /api/search?query=profile — find relevant project files
- GET /api/file?path=src/main.py — read a workspace file
- PUT /api/file — save a JSON body with path and content
- POST /api/chat — run the Gemini tool-calling agent

## Run tests

```bash
pip install -r backend/requirements-dev.txt
pytest -q backend/tests
npm install
npm run build
```

**W-Code — Engineering with intelligence.**  
By CüS Studio®.
