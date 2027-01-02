"""Single-owner password authentication and short-lived server-side sessions."""
from __future__ import annotations
import base64, hashlib, hmac, os, secrets, threading, time
from collections import defaultdict, deque
from dataclasses import dataclass

COOKIE_NAME = "codebox_session"
SESSION_TTL_SECONDS = int(os.getenv("SESSION_TTL_SECONDS", "43200"))
LOGIN_WINDOW_SECONDS = 900
LOGIN_MAX_ATTEMPTS = 5
PBKDF2_ITERATIONS = 310_000

def password_hash(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    enc = lambda value: base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")
    return f"pbkdf2_sha256$" + str(PBKDF2_ITERATIONS) + "$" + enc(salt) + "$" + enc(digest)

def _decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))

def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations_text, salt_text, digest_text = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256": return False
        iterations = int(iterations_text)
        if iterations < 100_000 or iterations > 2_000_000: return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), _decode(salt_text), iterations)
        return hmac.compare_digest(actual, _decode(digest_text))
    except (ValueError, TypeError):
        hmac.compare_digest(hashlib.sha256(password.encode()).digest(), b"\0" * 32)
        return False

@dataclass
class Session:
    expires_at: float

class AuthManager:
    def __init__(self):
        self.password_hash = os.getenv("ACCESS_PASSWORD_HASH", "")
        self.session_secret = os.getenv("SESSION_SECRET", "")
        self.sessions: dict[str, Session] = {}
        self.attempts: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    @property
    def configured(self) -> bool:
        return bool(self.password_hash and len(self.session_secret) >= 32)

    def validate_configuration(self):
        if not self.password_hash or not self.session_secret:
            raise RuntimeError("Set ACCESS_PASSWORD_HASH and SESSION_SECRET before starting Codebox.")
        if len(self.session_secret) < 32:
            raise RuntimeError("SESSION_SECRET must contain at least 32 characters.")
        if not self.password_hash.startswith("pbkdf2_sha256$"):
            raise RuntimeError("ACCESS_PASSWORD_HASH must be a PBKDF2-SHA256 hash.")

    def _signature(self, session_id: str) -> str:
        digest = hmac.new(self.session_secret.encode(), session_id.encode(), hashlib.sha256).digest()
        return base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")

    def _allowed_attempt(self, client_ip: str) -> bool:
        now = time.time()
        with self.lock:
            attempts = self.attempts[client_ip]
            while attempts and attempts[0] < now - LOGIN_WINDOW_SECONDS: attempts.popleft()
            if len(attempts) >= LOGIN_MAX_ATTEMPTS: return False
            attempts.append(now)
            return True

    def login(self, password: str, client_ip: str) -> str | None:
        if not self._allowed_attempt(client_ip) or not verify_password(password, self.password_hash):
            return None
        session_id = secrets.token_urlsafe(32)
        with self.lock:
            self.sessions[hashlib.sha256(session_id.encode()).hexdigest()] = Session(time.time() + SESSION_TTL_SECONDS)
            self.attempts.pop(client_ip, None)
        return session_id + "." + self._signature(session_id)

    def validate(self, cookie_value: str | None) -> bool:
        if not cookie_value or "." not in cookie_value: return False
        session_id, signature = cookie_value.rsplit(".", 1)
        if not hmac.compare_digest(signature, self._signature(session_id)): return False
        key = hashlib.sha256(session_id.encode()).hexdigest()
        with self.lock:
            session = self.sessions.get(key)
            if not session: return False
            if session.expires_at <= time.time():
                self.sessions.pop(key, None)
                return False
            return True

    def logout(self, cookie_value: str | None):
        if not cookie_value or "." not in cookie_value: return
        session_id, signature = cookie_value.rsplit(".", 1)
        if hmac.compare_digest(signature, self._signature(session_id)):
            with self.lock:
                self.sessions.pop(hashlib.sha256(session_id.encode()).hexdigest(), None)

auth_manager = AuthManager()
