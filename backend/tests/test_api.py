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
    monkeypatch.setattr(main, "ACCESS_TOKEN", None)
    monkeypatch.setattr(main, "REQUIRE_ACCESS_TOKEN", False)
    tmp_path.mkdir(exist_ok=True)
    with TestClient(main.app) as test_client:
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


def test_workspace_routes_require_access_token_when_configured(api, monkeypatch):
    monkeypatch.setattr(main, "ACCESS_TOKEN", "test-token")
    response = api.get("/api/files")
    assert response.status_code == 401

    authorized = api.get("/api/files", headers={"X-W-Code-Token": "test-token"})
    assert authorized.status_code == 200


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
