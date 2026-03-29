# One-Click Start + Stability Guide

## Quick Start (Windows)

Run from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-seclab.ps1
```

Or just double-click:

```text
start-seclab.bat
```

## What The Script Does

1. Checks local prerequisites (`node`, `npm`, `powershell`).
2. Checks Docker daemon and tries to start Docker Desktop if needed.
3. Checks DB port from `backend/.env` (`DB_HOST` + `DB_PORT`).
4. If DB is local and port is down, tries to start/create a local MySQL container.
5. Starts backend (`seclab-ai-platform/backend`, `npm run dev`) in a new terminal.
6. Waits for backend health endpoint: `GET /api/health`.
7. Starts frontend (`seclab-ai-platform/frontend`, `npm run dev`) in a new terminal.
8. Detects AI runtime mode and prints a clear status.

## Useful Flags

```powershell
# Skip Docker checks
.\start-seclab.ps1 -SkipDocker

# Rebuild RAG index automatically if missing/empty
.\start-seclab.ps1 -AutoReindex

# Dry run: print actions only
.\start-seclab.ps1 -DryRun

# Do not auto-open browser
.\start-seclab.ps1 -NoBrowser
```

## Stability Rules (Docker + AI)

### Docker Stability

Treat Docker as stable when:

1. `docker info` returns successfully.
2. `docker compose version` is available.
3. Lab containers can be started from backend without daemon errors.

If Docker is not stable:

- Core platform pages may still run.
- On-demand lab environments and containerized challenge runtimes can fail.

### AI Stability

The script classifies AI mode into these states:

1. `READY`
AI is enabled, API key is present, and RAG index exists with chunks.
Expected behavior: LLM + retrieval (`llm_rag` path).

2. `DEGRADED`
AI key is missing (or disabled path).
Expected behavior: retrieval-only fallback responses.

3. `WARMING_UP`
Index is missing/empty.
Expected behavior: AI answers exist but quality/coverage is unstable until reindex is done.

4. `DISABLED`
`AI_ENABLED=false`.
Expected behavior: no full AI generation path.

## Recommended "Demo-Ready" Checklist

1. Backend health endpoint returns success.
2. Frontend is reachable on `http://127.0.0.1:3000`.
3. Docker daemon is ready (`docker info`).
4. AI mode is `READY`.
5. If AI mode is `WARMING_UP`, run:

```powershell
cd .\seclab-ai-platform\backend
npm run ai:reindex
```
