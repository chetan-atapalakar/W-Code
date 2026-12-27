# Codebox Phase 1 — secure core

Codebox is a private, single-owner coding workspace. Phase 1 adds password sessions and a backend client for a private self-hosted Piston runner. It does not use the public Piston API.

## Security boundary
- The FastAPI application never executes submitted code locally.
- The runner URL must point to a private Piston service. Public emkc.org URLs are rejected.
- Piston port 2000 must be firewalled so only the API host can reach it.
- Piston must run on a separate VPS with cgroup v2 and isolated execution. Never mount the Docker socket into FastAPI.

## Environment
Production requires ACCESS_PASSWORD_HASH and SESSION_SECRET (at least 32 characters). Generate a password hash with `python scripts/generate_password_hash.py`. Copy the printed hash into the server environment. Never commit the real password or hash.

## Piston
Set PISTON_API_URL to the private base URL, such as http://piston:2000 on a private network. Confirm the pinned versions in backend/runner.py against GET /api/v2/runtimes before enabling runs.

Recommended Piston host settings:
- PISTON_DISABLE_NETWORKING=true
- PISTON_MAX_PROCESS_COUNT=32
- PISTON_MAX_OPEN_FILES=32
- PISTON_MAX_FILE_SIZE=1000000
- PISTON_OUTPUT_MAX_SIZE=20000
- PISTON_COMPILE_TIMEOUT=10000; PISTON_RUN_TIMEOUT=5000
- PISTON_COMPILE_CPU_TIME=10000; PISTON_RUN_CPU_TIME=5000
- PISTON_COMPILE_MEMORY_LIMIT=134217728; PISTON_RUN_MEMORY_LIMIT=134217728
- PISTON_MAX_CONCURRENT_JOBS=2

These host settings require verification against the installed Piston release.

## API
- POST /api/auth/login — password login; sets an HttpOnly session cookie.
- POST /api/auth/logout — invalidates the current session.
- GET /api/auth/status — checks session validity.
- GET /api/languages — five Phase 1 languages.
- POST /api/run — runs code through private Piston.
- Existing workspace and agent endpoints require a valid session.

## Limitations
Sessions are in-memory; restarting the API logs out the owner. The Piston VPS is not provisioned by this code change. Until it is privately deployed and tested, /api/run returns an unavailable response. The editor login UI migration is a separate frontend task.
