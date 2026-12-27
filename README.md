# W-Code

**An AI-native software engineering agent by CüS Studio.**

W-Code is a coding-focused agent workspace designed to help developers understand a codebase, plan changes, edit files and iterate on implementation with an AI assistant.

## Current release: 0.2 workspace foundation

- React + TypeScript coding workspace
- Monaco code editor
- Gemini-powered FastAPI backend
- Live workspace file explorer with file open, edit and save
- Workspace-scoped agent tools: list, read and write
- API endpoints connecting Monaco to real workspace files
- Responsive layout for desktop and mobile
- Initial CüS Studio visual system: warm off-white, ink black and lime green

> This is an early developer release. Terminal execution, Git operations, test orchestration, autonomous debugging and deployment workflows are planned, not yet implemented. The editor currently edits files in the backend workspace, not directly in the GitHub repository.

## Requirements

- Node.js 20+
- Python 3.10+
- Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

## Setup

### 1. Frontend

```bash
npm install
npm run dev
```

### 2. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Add your Gemini key to `backend/.env`:

```env
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash
```

Start the API from the `backend` directory:

```bash
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Run the frontend in a second terminal from the repository root:

```bash
npm run dev
```

In GitHub Codespaces, open port 5173 for the app. Keep port 8000 private.

## Workspace file API

- `GET /api/files` — list editable workspace files
- `GET /api/file?path=src/main.py` — read one file
- `PUT /api/file` — save a JSON object containing `path` and `content`
- The editor refreshes the active file and explorer after agent tasks.

## Workspace safety

The agent's file tools are restricted to the `workspace/` directory and enforce path traversal checks. The initial release does not execute shell commands. Do not expose the development server publicly with permissive CORS; configure allowed origins and authentication before deployment.

## Roadmap

1. Repository indexing and codebase map
2. Approval-based file diffs and patch review
3. Isolated terminal execution
4. Test runner and iterative debugging
5. Git status, diff, branch and commit tools
6. Project memory and task planning
7. CI/CD and deployment integrations

## Brand

**W-Code — Engineering with intelligence.**  
By CüS Studio®.
