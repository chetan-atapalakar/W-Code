import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "WORKSPACE", tmp_path)
    monkeypatch.setattr(main, "client", None)
    monkeypatch.setattr(main.auth_manager, "password_hash", __import__("security").password_hash("test-owner-password-123"))
    monkeypatch.setattr(main.auth_manager, "session_secret", "test-session-secret-which-is-long-enough-123456")
    monkeypatch.setattr(main, "APP_ORIGIN", "http://testserver")
    tmp_path.mkdir(exist_ok=True)
    with TestClient(main.app, base_url="http://testserver", headers={"Origin": "http://testserver"}) as test_client:
        login = test_client.post("/api/auth/login", json={"password": "test-owner-password-123"})
        assert login.status_code == 200
        yield test_client


def test_health_reports_missing_gemini_key(api):
    response = api.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "needs_api_key"


def test_file_write_and_read_round_trip(api):
    write_response = api.put(
        "/api/file",
        json={"path": "src/hello.py", "content": 'print("hello")\n'},
    )
    assert write_response.status_code == 200
    assert write_response.json()["saved"] is True

    read_response = api.get("/api/file", params={"path": "src/hello.py"})
    assert read_response.status_code == 200
    assert read_response.json()["content"] == 'print("hello")\n'
    assert read_response.json()["language"] == "python"


def test_file_listing_exposes_workspace_files_only(api):
    api.put("/api/file", json={"path": "src/app.ts", "content": "export {};"})
    response = api.get("/api/files")
    assert response.status_code == 200
    assert any(item["path"] == "src/app.ts" for item in response.json()["files"])


@pytest.mark.parametrize("path", ["../outside.txt", ".env", ".env.local", ".git/config", "node_modules/pkg/index.js"])
def test_protected_paths_are_rejected(path, api):
    response = api.get("/api/file", params={"path": path})
    assert response.status_code == 400


def test_workspace_routes_require_a_valid_session(api):
    assert api.get("/api/files").status_code == 200
    api.post("/api/auth/logout")
    assert api.get("/api/files").status_code == 401


def test_login_rejects_wrong_password(api):
    client = TestClient(main.app, base_url="http://testserver", headers={"Origin": "http://testserver"})
    response = client.post("/api/auth/login", json={"password": "wrong-password"})
    assert response.status_code == 401


def test_chat_returns_clear_error_without_gemini_key(api):
    response = api.post("/api/chat", json={"message": "Explain this project"})
    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]


def test_symlink_paths_are_rejected(api, tmp_path):
    outside = tmp_path.parent / "outside-secret.txt"
    outside.write_text("do not expose", encoding="utf-8")
    link = tmp_path / "shortcut.txt"
    try:
        link.symlink_to(outside)
    except (OSError, NotImplementedError):
        pytest.skip("Symlinks are unavailable on this runner.")
    response = api.get("/api/file", params={"path": "shortcut.txt"})
    assert response.status_code == 400
    assert "Symbolic links" in response.json()["detail"]


def test_project_index_reports_languages_entry_points_and_symbols(api, tmp_path):
    source_dir = tmp_path / "src"
    source_dir.mkdir()
    (source_dir / "profiles.py").write_text(
        "from dataclasses import dataclass\n\n"
        "class CustomerProfile:\n    pass\n\n"
        "def build_customer_profile():\n    return CustomerProfile()\n",
        encoding="utf-8",
    )
    (tmp_path / "README.md").write_text("# Demo project\n", encoding="utf-8")
    (tmp_path / ".env").write_text("SECRET=do-not-index\n", encoding="utf-8")

    (tmp_path / ".npmrc").write_text("//registry.example/:_authToken=private\n", encoding="utf-8")
    private_dir = tmp_path / ".ssh"
    private_dir.mkdir()
    (private_dir / "id_ed25519").write_text("private-key-material", encoding="utf-8")
    (tmp_path / "service-account.json").write_text('{"private_key":"private"}', encoding="utf-8")

    response = api.get("/api/index")
    assert response.status_code == 200
    payload = response.json()
    paths = {item["path"] for item in payload["files"]}
    assert "README.md" in paths
    assert "src/profiles.py" in paths
    assert ".env" not in paths
    assert ".npmrc" not in paths
    assert ".ssh/id_ed25519" not in paths
    assert "service-account.json" not in paths
    assert payload["languages"]["python"] == 1
    profile = next(item for item in payload["files"] if item["path"] == "src/profiles.py")
    assert "CustomerProfile" in profile["symbols"]
    assert "build_customer_profile" in profile["symbols"]
    assert profile["imports"] == ["from dataclasses import dataclass"]


def test_project_search_ranks_relevant_files(api, tmp_path):
    source_dir = tmp_path / "src"
    source_dir.mkdir()
    (source_dir / "profiles.py").write_text(
        "class CustomerProfile:\n"
        "    def build_customer_profile(self):\n"
        "        return self\n",
        encoding="utf-8",
    )
    (source_dir / "payments.py").write_text(
        "def process_payment(amount):\n    return amount\n",
        encoding="utf-8",
    )

    response = api.get("/api/search", params={"query": "customer profile"})
    assert response.status_code == 200
    results = response.json()["results"]
    assert results
    assert results[0]["path"] == "src/profiles.py"
    assert "CustomerProfile" in results[0]["symbols"]


def test_project_index_rejects_traversal_and_requires_workspace_token(api, monkeypatch):
    assert api.get("/api/index", params={"path": ".."}).status_code == 400

    monkeypatch.setattr(main, "ACCESS_TOKEN", "test-token")
    assert api.get("/api/index").status_code == 401
    authorized = api.get("/api/index", headers={"X-W-Code-Token": "test-token"})
    assert authorized.status_code == 200



def test_languages_endpoint_returns_five_phase_one_languages(api):
    response = api.get("/api/languages")
    assert response.status_code == 200
    assert {item["id"] for item in response.json()["languages"]} == {"python", "javascript", "java", "c", "cpp"}


def test_run_endpoint_fails_closed_without_private_runner(api, monkeypatch):
    monkeypatch.delenv("PISTON_API_URL", raising=False)
    response = api.post("/api/run", json={"language": "python", "code": "print('hello')"})
    assert response.status_code == 503
    assert "Private Piston runner is not configured" in response.json()["detail"]


def test_run_endpoint_rejects_unknown_language(api):
    response = api.post("/api/run", json={"language": "unknown", "code": "hello"})
    assert response.status_code == 400


def test_session_cookie_is_http_only_and_secure(api):
    response = api.post("/api/auth/login", json={"password": "test-owner-password-123"})
    assert response.status_code == 200
    cookie = response.headers.get("set-cookie", "").lower()
    assert "httponly" in cookie
    assert "secure" in cookie
    assert "samesite=strict" in cookie
