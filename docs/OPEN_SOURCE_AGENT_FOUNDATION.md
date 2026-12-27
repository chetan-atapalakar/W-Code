# Open-source agent foundation

W-Code keeps its own product UI and Gemini provider integration. The agent runtime now follows established open-source coding-agent patterns without copying another project's source files into this repository.

## Projects reviewed

- [OpenHands Software Agent SDK](https://github.com/OpenHands/software-agent-sdk) — MIT. Its public SDK separates agents, conversations, tools, and workspaces, and supports both local and isolated workspaces. W-Code adopts the explicit tool/workspace boundary and inspect → edit → report workflow. Its terminal tools are intentionally not enabled in W-Code yet.
- [Hugging Face smolagents](https://github.com/huggingface/smolagents) — Apache-2.0. It documents tool-calling agents and emphasizes that code execution must run inside a real sandbox. W-Code follows that security boundary and does not execute model-generated code on the API host.

No third-party source files are vendored in W-Code. The links above are architecture references; their licenses remain with their respective projects.

## Current W-Code agent capabilities

1. Multi-turn chat context is passed to Gemini for each request.
2. A bounded tool loop lets Gemini call tools repeatedly, up to W_CODE_MAX_AGENT_STEPS.
3. Workspace tools: list files, read text files, write text files, and search file contents.
4. Workspace path checks block traversal, symlinks, dependency folders, Git metadata, and environment/credential files.
5. A deployment access token can protect file and chat endpoints.
6. The agent reports tool steps and changed paths. It does not claim to run tests or shell commands.

## Deliberately not enabled yet

W-Code does not run shell commands or arbitrary code on the web server. Adding a terminal without an isolated workspace would let model mistakes or malicious project instructions execute with the backend's permissions.

The next execution layer should use an ephemeral Docker/Kubernetes workspace or a managed sandbox. After that, W-Code can add approval-based diffs, test execution, and Git operations.

## Configuration

- GEMINI_API_KEY: Gemini Developer API key; server-side only.
- GEMINI_MODEL: defaults to gemini-3.5-flash.
- W_CODE_ACCESS_TOKEN: required on Render deployments; enter the same value in the W-Code unlock screen.
- ALLOWED_ORIGINS: comma-separated frontend origins allowed by the backend.
- VITE_API_BASE_URL: frontend build-time URL of the backend API.
- W_CODE_WORKSPACE: optional absolute path for the project workspace.
