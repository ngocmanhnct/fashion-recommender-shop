from datetime import timedelta

import pytest

from app.clock import utc_now
from app.recompute.queue import (
    RECOMMENDATION,
    SEGMENT_ASSIGN,
    delete_if_unchanged,
    fetch_due,
    pending_counts,
    record_failure,
    retry_delay_seconds,
)
from tests.db_helpers import create_account, request_recompute


@pytest.mark.parametrize(
    ("attempts", "seconds"), [(0, 10), (1, 10), (2, 20), (3, 40), (6, 320), (7, 600), (99, 600)]
)
def test_retry_delay_doubles_from_10_seconds_up_to_10_minutes(attempts, seconds):
    assert retry_delay_seconds(attempts) == seconds


def test_fetch_due_returns_only_due_requests_of_given_types_oldest_first(db):
    a = create_account(db, "a@test.vn")
    b = create_account(db, "b@test.vn")
    c = create_account(db, "c@test.vn")
    request_recompute(db, b, RECOMMENDATION, delay_ms=-2000)
    request_recompute(db, a, RECOMMENDATION, delay_ms=-1000)
    request_recompute(db, c, RECOMMENDATION, delay_ms=60_000)  # chưa đến hạn
    request_recompute(db, a, SEGMENT_ASSIGN, delay_ms=-3000)  # loại việc không lấy
    due = fetch_due(db, [RECOMMENDATION], limit=10)
    assert [(r.account_id, r.task_type) for r in due] == [
        (b, RECOMMENDATION),
        (a, RECOMMENDATION),
    ]
    assert due[0].version == 1 and due[0].attempts == 0
    assert len(fetch_due(db, [RECOMMENDATION, SEGMENT_ASSIGN], limit=2)) == 2
    assert fetch_due(db, [], limit=10) == []


def test_delete_only_when_no_new_request_arrived(db):
    a = create_account(db, "a@test.vn")
    b = create_account(db, "b@test.vn")
    request_recompute(db, a, RECOMMENDATION)
    request_recompute(db, b, RECOMMENDATION)
    first, second = fetch_due(db, [RECOMMENDATION], limit=10)
    request_recompute(db, second.account_id, RECOMMENDATION)  # khách lại thao tác
    assert delete_if_unchanged(db, first) is True
    assert delete_if_unchanged(db, second) is False
    (left,) = fetch_due(db, [RECOMMENDATION], limit=10)
    assert (left.account_id, left.version) == (second.account_id, 2)


def test_record_failure_counts_attempt_and_postpones(db):
    a = create_account(db, "a@test.vn")
    request_recompute(db, a, RECOMMENDATION)
    (request,) = fetch_due(db, [RECOMMENDATION], limit=10)
    before = utc_now()
    assert record_failure(db, request, "ValueError: " + "x" * 2000) == 10
    row = db.recompute_request.find_one()
    attempts, error, due_at = row["attempts"], row["lastError"], row["dueAt"]
    assert fetch_due(db, [RECOMMENDATION], limit=10) == []
    assert attempts == 1
    assert len(error) == 1000 and error.startswith("ValueError")
    assert before + timedelta(seconds=9) <= due_at <= utc_now() + timedelta(seconds=11)


def test_record_failure_keeps_due_time_of_newer_request(db):
    a = create_account(db, "a@test.vn")
    request_recompute(db, a, RECOMMENDATION)
    (request,) = fetch_due(db, [RECOMMENDATION], limit=10)
    request_recompute(db, a, RECOMMENDATION)
    assert record_failure(db, request, "boom") is None
    (still_due,) = fetch_due(db, [RECOMMENDATION], limit=10)
    assert (still_due.version, still_due.attempts) == (2, 0)


def test_pending_counts_by_task_type(db):
    a = create_account(db, "a@test.vn")
    b = create_account(db, "b@test.vn")
    request_recompute(db, a, RECOMMENDATION)
    request_recompute(db, b, RECOMMENDATION, delay_ms=300_000)
    request_recompute(db, a, SEGMENT_ASSIGN)
    assert pending_counts(db) == {
        RECOMMENDATION: {"total": 2, "due": 1},
        SEGMENT_ASSIGN: {"total": 1, "due": 1},
    }
