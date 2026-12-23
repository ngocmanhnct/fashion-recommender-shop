"""Test phân nhóm khách hàng cần CSDL: đọc R, F, M, ghi mô hình, gán nhóm, huấn luyện lại."""

from datetime import datetime, timedelta

import pytest
from pymongo.errors import PyMongoError

from app.clock import to_utc
from app.main import nightly_job, task_handlers
from app.recommendation.cache import ModelCache
from app.recompute.queue import SEGMENT_ASSIGN
from app.recompute.worker import RecomputeWorker
from app.segmentation import evaluate, store
from app.segmentation.rfm import load_rfm
from app.simulation.personas import DEMO_ACCOUNTS, assign_personas, customer_email
from tests.db_helpers import add_order, create_account, request_recompute, set_order_status
from tests.test_segmentation_model import GROUPS, make_customers

NOW = datetime(2026, 10, 28, 9, 0)


def add_customer(db, email, recency, frequency, monetary):
    """Khách có `frequency` đơn Đã giao, tổng `monetary`, đơn gần nhất cách NOW `recency` ngày."""
    account_id = create_account(db, email)
    for i in range(frequency):
        add_order(
            db, account_id, at=NOW - timedelta(days=recency + 3 * i), total=monetary // frequency
        )
    return account_id


def add_groups(db, per_group=8):
    """Khách của 4 nhóm rõ rệt (như test không cần CSDL); trả về {mã tài khoản: kiểu khách}."""
    rows, kinds = make_customers(per_group)
    return {
        add_customer(
            db, f"kh{row.account_id}@test.vn", row.recency, row.frequency, row.monetary
        ): kinds[row.account_id]
        for row in rows
    }


def segment_of(db, account_id):
    row = db.account_segment.find_one({"_id": account_id})
    return row and db.customer_segment.find_one({"_id": row["segmentId"]})["code"]


def test_load_rfm_counts_only_delivered_orders_of_customers(db):
    a = create_account(db, "a@test.vn")
    add_order(db, a, at=NOW - timedelta(days=30), total=200_000)
    add_order(db, a, at=NOW - timedelta(days=5, hours=2), total=300_000)
    add_order(db, a, at=NOW - timedelta(days=1), total=900_000, status="CANCELLED")
    add_order(db, a, at=NOW - timedelta(days=1), total=900_000, status="SHIPPING")
    b = create_account(db, "b@test.vn")
    add_order(db, b, at=NOW - timedelta(days=1), total=500_000, status="PENDING")
    admin = create_account(db, "admin@test.vn", role="ADMIN")
    add_order(db, admin, at=NOW, total=100_000)
    rows = load_rfm(db, NOW)
    assert [(r.account_id, r.recency, r.frequency, r.monetary) for r in rows] == [
        (a, 5, 2, 500_000)
    ]
    assert load_rfm(db, NOW, [b]) == []
    assert load_rfm(db, NOW, []) == []


def test_retrain_saves_model_segments_and_assignments(db):
    truth = add_groups(db)
    assert store.retrain(db, NOW) is not None
    model, segment_ids, trained_at = store.load_model(db)
    assert trained_at == NOW
    assert len(model.segments) == len(segment_ids) == 4
    stored = db.segment_model.find_one()
    assert stored["clusterCount"] == 4 and stored["customerCount"] == 32
    assert stored["silhouette"] >= 0.3
    assert db.account_segment.count_documents({}) == 32
    for account_id, code in truth.items():
        assert segment_of(db, account_id) == code


def test_retrain_without_enough_customers_keeps_nothing(db):
    add_customer(db, "a@test.vn", 5, 2, 400_000)
    assert store.retrain(db, NOW) is None
    assert store.load_model(db) is None


def test_assign_uses_current_model_without_retraining(db):
    add_groups(db)
    store.retrain(db, NOW)
    newcomer = add_customer(db, "moi@test.vn", 2, 1, 250_000)
    before = db.segment_model.count_documents({})
    store.assign_account(db, newcomer, NOW)
    assert db.segment_model.count_documents({}) == before
    row = db.account_segment.find_one({"_id": newcomer})
    assert (row["rfmRecency"], row["rfmFrequency"], row["rfmMonetary"]) == (2, 1, 250_000)
    assert segment_of(db, newcomer) == "NEW"


def test_assign_without_model_trains_first_and_without_orders_removes_row(db):
    truth = add_groups(db)
    vip = next(a for a, c in truth.items() if c == "VIP")
    store.assign_account(db, vip, NOW)
    assert store.load_model(db) is not None
    assert db.account_segment.count_documents({}) == 32
    # BR-24: không còn đơn Đã giao (vd dữ liệu bị sửa tay) thì không còn bản ghi.
    set_order_status(db, vip, "CANCELLED")
    store.assign_account(db, vip, NOW)
    assert segment_of(db, vip) is None


def test_retrain_if_due_once_a_week(db):
    add_groups(db)
    assert store.retrain_if_due(db, NOW) is True
    assert store.retrain_if_due(db, NOW + timedelta(days=6)) is False
    assert store.retrain_if_due(db, NOW + timedelta(days=7) - timedelta(minutes=5)) is True
    assert db.segment_model.count_documents({}) == 2
    assert db.customer_segment.count_documents({}) == 4


def test_nightly_reassigns_with_current_recency_without_retraining(db):
    truth = add_groups(db)
    store.retrain(db, NOW)
    customer = next(iter(truth))
    before = db.account_segment.find_one({"_id": customer})
    assert store.retrain_if_due(db, NOW + timedelta(days=6)) is False
    assert db.segment_model.count_documents({}) == 1
    after = db.account_segment.find_one({"_id": customer})
    assert after["rfmRecency"] == before["rfmRecency"] + 6
    assert after["computedAt"] == to_utc(NOW + timedelta(days=6))


def test_reassign_moves_lapsed_customer_to_lost(db):
    assert store.reassign_all(db, NOW) == 0  # chưa có mô hình: không làm gì
    truth = add_groups(db)
    store.retrain(db, NOW)
    new = next(a for a, c in truth.items() if c == "NEW")
    assert store.reassign_all(db, NOW + timedelta(days=290)) == len(truth)
    assert segment_of(db, new) == "LOST"


def test_worker_handles_segment_assign_and_nightly_job_trains(db):
    truth = add_groups(db)
    lost = next(a for a, c in truth.items() if c == "LOST")
    request_recompute(db, lost, SEGMENT_ASSIGN)
    worker = RecomputeWorker(db, task_handlers(ModelCache()))
    try:
        assert worker.tick() == 1
    finally:
        worker.stop()
    assert segment_of(db, lost) == "LOST"
    # Việc mỗi đêm: mô hình vừa huấn luyện chưa đủ 1 tuần nên không huấn luyện lại.
    nightly_job(ModelCache())(db)
    assert db.segment_model.count_documents({}) == 1


def test_nightly_job_survives_segmentation_error(db, monkeypatch):
    def broken(db, now):
        raise RuntimeError("hỏng")

    monkeypatch.setattr(store, "retrain_if_due", broken)
    a = add_customer(db, "a@test.vn", 5, 1, 100_000)
    nightly_job(ModelCache())(db)
    assert db.recompute_request.distinct("accountId") == [a]


def test_evaluate_compares_with_simulated_personas(db, capsys):
    labels = assign_personas(30, 7)
    for index, persona in enumerate(labels, start=1):
        r, f, m = {
            "VIP": GROUPS["VIP"],
            "LOYAL": GROUPS["LOYAL"],
            "SAVER": GROUPS["LOYAL"],
            "NEW": GROUPS["NEW"],
        }.get(persona, GROUPS["LOST"])
        account_id = create_account(db, customer_email(index))
        if persona != "BROWSER":
            for i in range(f):
                add_order(db, account_id, at=NOW - timedelta(days=r + index % 5 + i), total=m // f)
    demo = create_account(db, DEMO_ACCOUNTS[0].email)
    add_order(db, demo, at=NOW - timedelta(days=3), total=9_000_000)
    assert evaluate.main(["--seed", "7"], db=db) == 0
    out = capsys.readouterr().out
    assert "Điểm gãy (Elbow)" in out and "ARI = " in out and "| Khách VIP |" in out
    assert store.load_model(db) is None  # không --save thì không ghi
    assert evaluate.true_personas(db, 7)[demo] == DEMO_ACCOUNTS[0].persona
    assert "Đã ghi mô hình" in evaluate.run(db, 7, save=True, now=NOW)
    assert store.load_model(db) is not None


def test_evaluate_without_data(db):
    assert evaluate.run(db, 7, save=False, now=NOW).startswith("Chưa đủ dữ liệu")


def test_failed_save_keeps_the_previous_model(db, monkeypatch):
    add_groups(db)
    store.retrain(db, NOW)
    before = list(db.customer_segment.find()), list(db.account_segment.find())
    real = store._assignments

    def duplicated(*args):
        rows = real(*args)
        return [*rows, rows[0]]  # trùng _id: lỗi ở lệnh ghi cuối cùng của giao dịch

    monkeypatch.setattr(store, "_assignments", duplicated)
    with pytest.raises(PyMongoError):
        store.retrain(db, NOW + timedelta(days=7))
    assert (list(db.customer_segment.find()), list(db.account_segment.find())) == before
    assert db.segment_model.count_documents({}) == 1
