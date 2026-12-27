# Project Index and Relevance Search

W-Code 0.4 adds a lightweight project map so the agent can locate relevant code before reading or editing files.

## What is indexed

The indexer walks the selected workspace directory and reads supported UTF-8 text files. For each file it records:

- Relative path, detected language, byte size, and line count
- Up to 12 detected declarations (functions, classes, types, and similar symbols)
- Up to 8 import or include lines

It also reports language counts, likely entry points, total indexed bytes, and whether a configured limit truncated the scan. Source contents are not included in the project-map API response.

## Safety and limits

The indexer uses the same workspace path validation as file operations. It does not follow symbolic links and skips protected paths such as .git, dependency directories, environment files, and credential files. Binary, unreadable, unsupported, and oversized files are skipped.

The scan is bounded to 250 files, 2 MB of total indexed content, and 100 KB per file. These limits keep each request predictable on small deployments.

## Relevance search

GET /api/search?query=<term> ranks indexed files using a simple lexical score based on path names, detected symbols, and text occurrences. It returns a small number of file paths, matching terms, symbols, and short line excerpts.

This is intentionally not an embedding or vector search system. It has no external service dependency and does not incur a separate embedding cost. A later release can add semantic search behind the same interface if a persistent index and resource budget are available.

## Agent workflow

For broad tasks, W-Code should:

1. Call index_project to understand the workspace layout and likely entry points.
2. Call search_project_files to locate the parts related to the requested change.
3. Read only the relevant files with read_file.
4. Make focused edits with write_file and report what changed.

Narrow tasks can still use direct file listing and text search without indexing the whole workspace.

## HTTP endpoints

- GET /api/index?path=. — return the project map.
- GET /api/search?query=profile&path=.&limit=8 — return ranked files.

Both endpoints use the same workspace access-token protection as the file and chat endpoints.
