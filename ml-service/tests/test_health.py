from fastapi.testclient import TestClient

from app.main import app
from app.recompute.queue import RECOMMENDATION, SEGMENT_ASSIGN
from tests.db_helpers import create_account, request_recompute


def test_health_returns_up():
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "UP"}


def test_health_does_not_need_database(monkeypatch):
    # MongoDB không chạy (cổng 1 luôn từ chối): /health vẫn UP, trạng thái hàng đợi báo lỗi.
    monkeypatch.setenv("MONGODB_URI", "mongodb://127.0.0.1:1/x")
    monkeypatch.setattr("app.db.SERVER_SELECTION_TIMEOUT_MS", 100)
    monkeypatch.setenv("RECOMPUTE_WORKER_ENABLED", "false")
    with TestClient(app) as client:
        assert client.get("/health").json() == {"status": "UP"}
        status = client.get("/recompute/status").json()
    assert status["running"] is False
    assert status["pending"] is None
    assert status["pendingError"].startswith("ServerSelectionTimeoutError")


def test_recompute_status_counts_pending_requests(db, mongo_uri, monkeypatch):
    a = create_account(db, "a@test.vn")
    request_recompute(db, a, RECOMMENDATION)
    monkeypatch.setenv("MONGODB_URI", mongo_uri)
    monkeypatch.setenv("RECOMPUTE_WORKER_ENABLED", "false")
    with TestClient(app) as client:
        status = client.get("/recompute/status").json()
    assert status["pending"] == {RECOMMENDATION: {"total": 1, "due": 1}}
    assert status["taskTypes"] == [RECOMMENDATION, SEGMENT_ASSIGN]
