import time
from datetime import datetime

import pytest
from pymongo.errors import OperationFailure

from app.clock import VIETNAM, utc_now
from app.recompute.queue import RECOMMENDATION, SEGMENT_ASSIGN
from app.recompute.worker import LOCK_NAME, RecomputeWorker
from tests.db_helpers import create_account, request_recompute


def rows(db):
    return list(db.recompute_request.find().sort("_id", 1))


@pytest.fixture
def make_worker():
    workers = []

    def make(database, handlers, **kwargs):
        kwargs.setdefault("poll_interval_seconds", 0.05)
        worker = RecomputeWorker(database, handlers, **kwargs)
        workers.append(worker)
        return worker

    yield make
    for worker in workers:
        worker.stop()


def test_processes_due_requests_and_leaves_other_task_types(db, make_worker):
    a = create_account(db, "a@test.vn")
    request_recompute(db, a, RECOMMENDATION)
    request_recompute(db, a, SEGMENT_ASSIGN)
    seen = []
    worker = make_worker(db, {RECOMMENDATION: lambda db, req: seen.append(req.account_id)})

    assert worker.tick() == 1
    assert seen == [a]
    assert [(r["taskType"], r["version"]) for r in rows(db)] == [(SEGMENT_ASSIGN, 1)]
    assert worker.processed == 1 and worker.failed == 0
    assert worker.tick() == 0


def test_failed_handler_keeps_request_and_schedules_retry(db, make_worker):
    a = create_account(db, "a@test.vn")
    request_recompute(db, a, RECOMMENDATION)

    def handler(db, req):
        raise ValueError("thiếu dữ liệu")

    worker = make_worker(db, {RECOMMENDATION: handler})
    assert worker.tick() == 1
    (row,) = rows(db)
    assert (row["version"], row["attempts"]) == (1, 1)
    assert row["lastError"] == "ValueError: thiếu dữ liệu"
    assert worker.failed == 1
    assert worker.tick() == 0  # chưa đến hạn thử lại (10 giây)


def test_request_arriving_during_computation_is_computed_once_more(db, make_worker):
    a = create_account(db, "a@test.vn")
    request_recompute(db, a, RECOMMENDATION)
    calls = []

    def handler(db, req):
        calls.append(req.version)
        if len(calls) == 1:
            request_recompute(db, a, RECOMMENDATION)

    worker = make_worker(db, {RECOMMENDATION: handler})
    worker.tick()
    assert [(r["version"], r["attempts"]) for r in rows(db)] == [(2, 0)]
    worker.tick()
    worker.tick()
    assert calls == [1, 2]
    assert rows(db) == []


def test_only_one_worker_holds_the_lock(db, make_worker):
    a = create_account(db, "a@test.vn")
    request_recompute(db, a, RECOMMENDATION)
    first = make_worker(db, {RECOMMENDATION: lambda db, req: None})
    second = make_worker(db, {RECOMMENDATION: lambda db, req: None}, lock_retry_seconds=0)

    assert first.tick() == 1 and first.holds_lock
    request_recompute(db, a, RECOMMENDATION)
    assert second.tick() == 0
    assert not second.holds_lock
    assert "khác đang lấy việc" in second.last_error

    first.stop()
    assert second.tick() == 1 and second.holds_lock
    assert second.last_error is None


def test_expired_lock_of_a_dead_worker_is_taken_over(db, make_worker):
    dead = make_worker(db, {}, lease_seconds=0.2)
    dead.tick()
    dead._holds_lock = False  # tiến trình chết đột ngột: không nhả khóa, không gia hạn
    worker = make_worker(db, {}, lock_retry_seconds=0)
    worker.tick()
    assert not worker.holds_lock
    time.sleep(0.4)
    worker.tick()
    assert worker.holds_lock
    # Bản cũ tỉnh lại thì thấy khóa đã có chủ khác và không giành lại.
    dead._next_lock_attempt = 0
    dead.tick()
    assert not dead.holds_lock and worker._lease()


def test_long_task_does_not_lose_the_lock(db, make_worker):
    request_recompute(db, create_account(db, "a@test.vn"), RECOMMENDATION)
    lease = 0.6
    worker = make_worker(db, {RECOMMENDATION: lambda db, req: time.sleep(2)}, lease_seconds=lease)
    worker.start()
    deadline = time.monotonic() + 5
    while not worker.holds_lock and time.monotonic() < deadline:
        time.sleep(0.01)
    time.sleep(2 * lease)  # việc vẫn đang chạy, đã quá hạn khóa ban đầu
    assert worker.processed == 0
    assert db.worker_lock.find_one({"_id": LOCK_NAME})["expiresAt"] > utc_now()
    other = make_worker(db, {}, lock_retry_seconds=0)
    other.tick()
    assert not other.holds_lock


def test_survives_unreachable_database_and_reports_it(broken_db, make_worker):
    worker = make_worker(broken_db, {RECOMMENDATION: lambda db, req: None})
    assert worker.tick() == 0
    assert worker.tick() == 0
    assert worker.last_error == "Chưa kết nối được MongoDB"
    assert not worker.holds_lock


def test_background_thread_picks_up_new_requests(db, make_worker):
    a = create_account(db, "a@test.vn")
    done = []
    worker = make_worker(db, {RECOMMENDATION: lambda db, req: done.append(req.account_id)})
    worker.start()
    worker.start()  # gọi 2 lần không tạo 2 luồng
    request_recompute(db, a, RECOMMENDATION)

    # Hàm xử lý chạy trước khi worker commit và tăng bộ đếm: chờ bộ đếm, không chờ `done` (#167).
    deadline = time.monotonic() + 5
    while worker.status()["processed"] < 1 and time.monotonic() < deadline:
        time.sleep(0.02)
    status = worker.status()
    worker.stop()

    assert done == [a]
    assert status["running"] is True and status["holdsLock"] is True
    assert status["taskTypes"] == [RECOMMENDATION]
    assert status["processed"] == 1 and status["lastPollAt"].endswith("Z")
    assert worker.status()["running"] is False and not worker.holds_lock


def test_full_batch_is_followed_by_next_batch_without_waiting(db, make_worker):
    accounts = [create_account(db, f"kh{i}@test.vn") for i in range(5)]
    for account_id in accounts:
        request_recompute(db, account_id, RECOMMENDATION)
    done = []
    worker = make_worker(
        db,
        {RECOMMENDATION: lambda db, req: done.append(req.account_id)},
        batch_size=2,
        poll_interval_seconds=30,
    )
    worker.start()
    deadline = time.monotonic() + 5
    while len(done) < 5 and time.monotonic() < deadline:
        time.sleep(0.02)
    worker.stop()

    # 3 lượt (2 + 2 + 1) chạy liền nhau; nếu chờ 30 giây giữa các lượt thì chỉ xong 2.
    assert sorted(done) == accounts


# ---- việc mỗi đêm ----


def vn(day, hour, minute=0):
    return datetime(2026, 10, day, hour, minute, tzinfo=VIETNAM)


def test_maintenance_runs_at_start_then_after_each_2am(db, make_worker):
    calls = []
    now = [vn(26, 10)]
    worker = make_worker(db, {}, maintenance=lambda db: calls.append(now[0]), clock=lambda: now[0])
    assert worker.maintenance_due(now[0])
    assert worker.tick() == 0
    assert calls == [vn(26, 10)]
    assert worker.status()["lastMaintenanceAt"] == "2026-10-26T10:00:00+07:00"

    for moment, expected in (
        (vn(26, 23), False),
        (vn(27, 1, 59), False),
        (vn(27, 2), True),
    ):
        assert worker.maintenance_due(moment) is expected
    now[0] = vn(27, 2, 1)
    assert worker.run_maintenance_if_due()
    assert not worker.run_maintenance_if_due()
    assert len(calls) == 2


def test_maintenance_error_waits_for_next_night(db, make_worker, caplog):
    def broken(db):
        raise RuntimeError("hỏng")

    worker = make_worker(db, {}, maintenance=broken, clock=lambda: vn(26, 10))
    assert worker.run_maintenance_if_due() is False
    assert "Lỗi khi chạy việc định kỳ" in caplog.text
    assert not worker.maintenance_due(vn(26, 11))


def test_maintenance_database_error_is_retried(db, make_worker):
    def broken(db):
        raise OperationFailure("hỏng")

    worker = make_worker(db, {}, maintenance=broken, clock=lambda: vn(26, 10))
    assert worker.tick() == 0
    assert worker.last_error is not None
    assert worker.last_maintenance_at is None


def test_no_maintenance_by_default(db, make_worker):
    worker = make_worker(db, {})
    assert not worker.maintenance_due(vn(26, 10))
    assert worker.run_maintenance_if_due() is False
