# Codebox security notes

## Phase 1 controls
- Passwords are checked against PBKDF2-SHA256 hashes with constant-time digest comparison.
- Login attempts are limited to five per client IP per rolling 15-minute window.
- Sessions use random identifiers, HMAC signatures, HttpOnly cookies, and server-side expiry records.
- Submitted code is sent only to a configured private Piston URL. The public Piston API is rejected.
- Request code/input sizes and concurrent requests are bounded.
- Piston must enforce CPU, wall-time, memory, process, file, output, and network restrictions at the host.

## Deployment rules
1. Keep Piston port 2000 off the public internet.
2. Never mount /var/run/docker.sock into the FastAPI application.
3. Use a separate runner host or private network with no secrets on the runner.
4. Use HTTPS and Secure cookies in production.
5. Keep secrets out of Git and logs.
6. Back up persistent project data and test restore.

## Remaining risks
Piston is a powerful execution service. A misconfigured host, privileged container, outdated kernel, or sandbox escape can compromise the runner machine. In-memory login limits and sessions reset on API restart and do not coordinate across multiple API instances. Unit tests cannot prove kernel-level isolation; hostile-code tests must run against the real VPS.
