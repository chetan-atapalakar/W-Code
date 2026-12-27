import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from security import AuthManager,password_hash,verify_password
from runner import LANGUAGES,RunnerUnavailable,run_code

def test_password_hash_round_trip():
    encoded=password_hash("correct horse battery staple")
    assert verify_password("correct horse battery staple",encoded)
    assert not verify_password("wrong",encoded)

def test_malformed_password_hash_is_rejected():
    assert not verify_password("anything","not-a-hash")

def test_session_lifecycle(monkeypatch):
    monkeypatch.setenv("SESSION_SECRET","s"*48)
    monkeypatch.setenv("ACCESS_PASSWORD_HASH",password_hash("a-long-owner-password"))
    manager=AuthManager()
    cookie=manager.login("a-long-owner-password","127.0.0.1")
    assert cookie and manager.validate(cookie)
    manager.logout(cookie)
    assert not manager.validate(cookie)

def test_login_rejects_wrong_password():
    manager=AuthManager()
    manager.password_hash=password_hash("correct password")
    manager.session_secret="s"*48
    assert manager.login("wrong","192.0.2.1") is None

def test_login_rate_limit():
    manager=AuthManager()
    manager.password_hash=password_hash("correct password")
    manager.session_secret="s"*48
    for _ in range(5): assert manager.login("wrong","192.0.2.2") is None
    assert manager.login("correct password","192.0.2.2") is None

def test_five_phase_one_languages():
    assert set(LANGUAGES)=={"python","javascript","java","c","cpp"}

def test_unknown_language_rejected():
    try: run_code("brainfuck","++++")
    except ValueError as exc: assert "Unsupported language" in str(exc)
    else: raise AssertionError("Unsupported language accepted")

def test_public_piston_rejected(monkeypatch):
    monkeypatch.setenv("PISTON_API_URL","https://emkc.org/api/v2/piston")
    try: run_code("python","print('no')")
    except RunnerUnavailable as exc: assert "public Piston" in str(exc)
    else: raise AssertionError("Public Piston URL accepted")

def test_large_code_rejected():
    try: run_code("python","x"*50001)
    except ValueError as exc: assert "50 KB" in str(exc)
    else: raise AssertionError("Oversized code accepted")
