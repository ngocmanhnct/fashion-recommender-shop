"""Test gợi ý cần CSDL: đọc dữ liệu, ghi collection recommendation, yêu cầu hàng loạt, API."""

from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.clock import local_now, to_utc, utc_now
from app.main import app, nightly_job, task_handlers
from app.recommendation import evaluate, ranker
from app.recommendation.cache import ModelCache
from app.recommendation.data import load_ages, load_orders, load_signals, sales_of
from app.recommendation.model import Suggestion
from app.recommendation.store import enqueue_all, make_handler, replace_recommendations
from app.recompute.queue import RECOMMENDATION, RecomputeRequest
from app.recompute.worker import RecomputeWorker
from tests import db_helpers
from tests.db_helpers import (
    add_names,
    add_product,
    add_survey,
    create_account,
    request_recompute,
    set_order_status,
)
from tests.test_recommendation_model import BRANDS, ITEMS, SHOES, SOCKS

NOW = datetime(2026, 10, 26, 10, 0)

CATEGORY_NAMES = {1: "Giày thể thao nam", 2: "Túi xách nữ", 3: "Vớ nam"}


@pytest.fixture
def rec_db(db):
    """CSDL test có 8 sản phẩm của test mô hình (sản phẩm 8 hết hàng)."""
    add_names(db, "category", CATEGORY_NAMES)
    add_names(db, "brand", BRANDS)
    for i in ITEMS:
        variant = (i.id, i.price, 0 if i.id == 8 else 10, None)
        add_product(
            db, i.id, i.category_id, i.brand_id, i.name, [variant], description=i.description
        )
    return db


def add_order(db, account_id, product_ids, status="DELIVERED", at=NOW - timedelta(days=10)):
    return db_helpers.add_order(db, account_id, product_ids, at, status)


def add_views(db, account_id, product_ids, at=NOW - timedelta(days=1)):
    db_helpers.add_views(db, account_id, product_ids, at)


def stored(db, account_id):
    return list(db.recommendation.find({"accountId": account_id}).sort("rankPosition", 1))


def handle(db, account_id, cache=None):
    handler = make_handler(cache or ModelCache(), clock=lambda: NOW)
    handler(db, RecomputeRequest(account_id, RECOMMENDATION, 1, 0, NOW))


# ---- đọc dữ liệu ----


def test_load_signals_reads_each_kind_of_interaction(rec_db):
    a = create_account(rec_db, "a@test.vn")
    add_order(rec_db, a, [1])
    add_order(rec_db, a, [3], status="CANCELLED")
    add_order(rec_db, a, [5], status="PENDING")
    add_views(rec_db, a, [2, 4])
    add_views(rec_db, a, [7], at=NOW - timedelta(days=31))
    times = {"updatedAt": to_utc(NOW), "createdAt": to_utc(NOW)}
    rec_db.cart_item.insert_one({"_id": 1, "accountId": a, "variantId": 6, "quantity": 1, **times})
    rec_db.wishlist_item.insert_one({"_id": 1, "accountId": a, "productId": 2, **times})
    add_survey(rec_db, a, [SHOES, SOCKS], "BRAND", brand_id=10)
    rec_db.account.update_one({"_id": a}, {"$set": {"birthdate": "2000-11-20"}})
    signals = load_signals(rec_db, a, NOW)
    assert signals.purchased == {1, 5}
    assert signals.purchased_at == {1: NOW - timedelta(days=10), 5: NOW - timedelta(days=10)}
    assert signals.age == 25  # chưa tới sinh nhật năm 2026
    assert signals.delivered_orders == 1
    assert signals.viewed == {2, 4}
    assert signals.cart == {6} and signals.wishlist == {2}
    # Thời điểm tương tác gần nhất của mọi sản phẩm còn tính (không có đơn đã hủy, lượt xem cũ).
    assert set(signals.last_at) == {1, 2, 4, 5, 6}
    assert signals.last_at[6] == NOW and signals.now == NOW
    assert signals.survey.category_ids == (SHOES, SOCKS)
    assert signals.survey.brand_id == 10 and signals.survey.style == "BRAND"
    assert signals.survey.answered_at is not None


def test_load_signals_only_for_customers(rec_db):
    admin = create_account(rec_db, "admin@test.vn")
    rec_db.account.update_one({"_id": admin}, {"$set": {"role": "ADMIN"}})
    skipped = create_account(rec_db, "b@test.vn")
    rec_db.survey_result.insert_one({"_id": skipped, "status": "SKIPPED"})
    assert load_signals(rec_db, admin, NOW) is None
    assert load_signals(rec_db, skipped, NOW).survey is None
    assert load_signals(rec_db, skipped, NOW).age is None


def test_load_ages_only_for_customers_with_a_birthdate(rec_db):
    a = create_account(rec_db, "a@test.vn", birthdate="2000-10-26")
    create_account(rec_db, "no-birthdate@test.vn")
    create_account(rec_db, "future@test.vn", birthdate="2030-01-01")
    create_account(rec_db, "admin@test.vn", role="ADMIN", birthdate="2000-10-26")
    assert load_ages(rec_db, NOW) == {a: 26}


# ---- ghi collection recommendation ----


def test_handler_overwrites_list_by_behaviour_survey_or_nothing(rec_db):
    a = create_account(rec_db, "a@test.vn")
    for i in range(3):
        other = create_account(rec_db, f"k{i}@test.vn")
        add_order(rec_db, other, [1, 6])
    add_order(rec_db, a, [1])

    handle(rec_db, a)
    rows = stored(rec_db, a)
    ids = [r["productId"] for r in rows]
    assert ids and 1 not in ids and 8 not in ids
    assert [r["rankPosition"] for r in rows] == list(range(1, len(rows) + 1))
    assert rows[0]["generatedAt"] == to_utc(NOW)
    assert any(r["reason"].endswith("cũng hay mua sản phẩm này") for r in rows)

    # Đơn bị hủy: chưa đủ dữ liệu, chưa làm khảo sát → danh sách bị xóa (trang chủ hiện bán chạy).
    set_order_status(rec_db, a, "CANCELLED")
    handle(rec_db, a)
    assert stored(rec_db, a) == []

    add_survey(rec_db, a, [SOCKS], "TREND")
    handle(rec_db, a)
    assert [r["productId"] for r in stored(rec_db, a)][:2] == [6, 7]


def test_handler_for_admin_or_empty_catalog_writes_nothing(rec_db):
    admin = create_account(rec_db, "admin@test.vn")
    rec_db.account.update_one({"_id": admin}, {"$set": {"role": "ADMIN"}})
    a = create_account(rec_db, "a@test.vn")
    add_survey(rec_db, a, [SHOES], "SAVER")
    replace_recommendations(rec_db, a, [], NOW)
    handle(rec_db, admin)
    assert stored(rec_db, admin) == []

    rec_db.product_variant.delete_many({})
    rec_db.product.delete_many({})
    cache = ModelCache()
    assert cache.get(rec_db) is None
    handle(rec_db, a, cache)
    assert stored(rec_db, a) == []


def test_worker_computes_requests_end_to_end(rec_db):
    a = create_account(rec_db, "a@test.vn")
    # Tiến trình lấy việc dùng giờ thật: lượt xem phải nằm trong 30 ngày tính đến hôm nay,
    # không theo NOW cố định (NOW quá 30 ngày thì khách không đủ ngưỡng, test đỏ từ 25/11).
    add_views(rec_db, a, [1, 2, 3, 4, 5], at=local_now() - timedelta(hours=1))
    request_recompute(rec_db, a, RECOMMENDATION)
    worker = RecomputeWorker(rec_db, task_handlers(ModelCache()))
    try:
        assert worker.poll_once() == 1
    finally:
        worker.stop()
    assert len(stored(rec_db, a)) == 7  # chưa mua gì: mọi sản phẩm còn hàng (trừ sản phẩm 8)
    assert rec_db.recompute_request.count_documents({}) == 0


def test_model_cache_rebuilds_when_data_changes(rec_db):
    cache = ModelCache(check_interval_seconds=0)
    first = cache.get(rec_db)
    assert cache.get(rec_db) is first
    a = create_account(rec_db, "a@test.vn")
    add_order(rec_db, a, [2])
    second = cache.get(rec_db)
    assert second is not first and second.vectors is first.vectors
    assert second.popularity[second.vectors.index[2]] == 1.0

    changed = {"minPrice": 900_000, "updatedAt": utc_now() + timedelta(minutes=1)}
    rec_db.product.update_one({"_id": 5}, {"$set": changed})
    third = cache.get(rec_db)
    assert third.vectors is not second.vectors
    cache.invalidate()
    assert cache.get(rec_db) is not third

    slow = ModelCache(check_interval_seconds=60)
    model = slow.get(rec_db)
    renamed = {"name": "Đổi tên", "updatedAt": utc_now() + timedelta(minutes=2)}
    rec_db.product.update_one({"_id": 1}, {"$set": renamed})
    assert slow.get(rec_db) is model


def test_model_cache_reads_sales_for_trending(rec_db):
    a = create_account(rec_db, "a@test.vn")
    add_order(rec_db, a, [2, 3], at=NOW - timedelta(days=1))
    add_order(rec_db, a, [5], status="CANCELLED", at=NOW - timedelta(days=1))
    add_order(rec_db, a, [6], at=NOW + timedelta(hours=1))
    sales = sales_of(load_orders(rec_db))
    assert sorted((p, q) for p, _, q, _ in sales) == [(2, 1), (3, 1), (6, 1)]
    assert {buyer for *_, buyer in sales} == {a}
    model = ModelCache().get(rec_db)
    trend = model.trending(NOW)
    index = model.vectors.index
    # Đơn hủy không tính; đơn đặt sau thời điểm gợi ý chưa tính.
    assert trend[index[2]] == trend[index[3]] > 0
    assert trend[index[5]] == trend[index[6]] == 0
    assert model.trending(NOW + timedelta(days=1))[index[6]] > 0


# ---- yêu cầu tính lại hàng loạt ----


def test_enqueue_all_requests_customers_with_data_and_merges(rec_db):
    buyer = create_account(rec_db, "buyer@test.vn")
    add_order(rec_db, buyer, [1])
    request_recompute(rec_db, buyer, RECOMMENDATION, delay_ms=300_000)
    viewer = create_account(rec_db, "viewer@test.vn")
    add_views(rec_db, viewer, [2])
    old_viewer = create_account(rec_db, "old@test.vn")
    add_views(rec_db, old_viewer, [2], at=NOW - timedelta(days=40))
    surveyed = create_account(rec_db, "survey@test.vn")
    add_survey(rec_db, surveyed, [SHOES], "SAVER")
    listed = create_account(rec_db, "listed@test.vn")
    replace_recommendations(rec_db, listed, [Suggestion(1, 0.5, "x", "POPULAR")], NOW)
    create_account(rec_db, "nothing@test.vn")
    admin = create_account(rec_db, "admin@test.vn")
    rec_db.account.update_one({"_id": admin}, {"$set": {"role": "ADMIN"}})
    add_views(rec_db, admin, [3])

    assert enqueue_all(rec_db, NOW - timedelta(days=30)) == 4
    rows = {r["accountId"]: r for r in rec_db.recompute_request.find()}
    assert set(rows) == {buyer, viewer, surveyed, listed}
    assert rows[buyer]["version"] == 2 and rows[buyer]["dueAt"] <= utc_now()


def test_failed_write_keeps_the_previous_list(rec_db):
    a = create_account(rec_db, "a@test.vn")
    replace_recommendations(rec_db, a, [Suggestion(1, 0.5, "cũ", "BEHAVIOR")], NOW)
    before = stored(rec_db, a)
    assert before[0]["score"] == 0.5 and before[0]["productId"] == 1
    # Bản ghi của tài khoản khác chiếm mất _id: thêm mới lỗi thì việc xóa cũng phải quay lui.
    rec_db.recommendation.insert_one({"_id": f"{a}:2", "accountId": -1})
    two = [Suggestion(2, 0.4, "mới", "BEHAVIOR"), Suggestion(3, 0.3, "mới", "BEHAVIOR")]
    with pytest.raises(PyMongoError):
        replace_recommendations(rec_db, a, two, NOW)
    assert stored(rec_db, a) == before


def test_train_ranker_learns_from_past_weeks_and_ranks(rec_db, monkeypatch):
    # Cửa hàng test rất nhỏ: hạ ngưỡng, giữ mọi ứng viên khách không mua để có đủ 2 loại nhãn.
    monkeypatch.setattr(ranker, "MIN_POSITIVES", 1)
    monkeypatch.setattr(ranker, "NEGATIVE_RATE", 1.0)
    accounts = [create_account(rec_db, f"k{i}@test.vn") for i in range(4)]
    for a in accounts:
        add_order(rec_db, a, [1], at=NOW - timedelta(days=20))
        add_order(rec_db, a, [2], at=NOW - timedelta(days=3))
    rec_db.account.update_many({}, {"$set": {"birthdate": "2000-01-15"}})
    cache = ModelCache(check_interval_seconds=60)
    assert cache.get(rec_db).ranker is None
    learned = cache.train_ranker(rec_db, NOW)
    # Tuần học cuối (7 ngày trước NOW): 4 khách đã mua giày 1, rồi mua giày 2 trong tuần đó.
    assert learned.summary.weeks == ranker.TRAINING_WEEKS
    assert learned.summary.cases == learned.summary.positives == 4
    assert cache.get(rec_db).ranker is learned
    handle(rec_db, accounts[0], cache)
    rows = stored(rec_db, accounts[0])
    assert rows and not {r["productId"] for r in rows} & {1, 2, 8}  # đã mua, hết hàng

    # Không còn đủ dữ liệu: bỏ mô hình cũ, quay về công thức.
    monkeypatch.setattr(ranker, "MIN_POSITIVES", 100)
    assert cache.train_ranker(rec_db, NOW) is None
    assert cache.get(rec_db).ranker is None


def test_nightly_job_rebuilds_model_and_enqueues(rec_db):
    a = create_account(rec_db, "a@test.vn")
    add_order(rec_db, a, [1])
    cache = ModelCache(check_interval_seconds=60)
    model = cache.get(rec_db)
    nightly_job(cache)(rec_db)
    assert cache.get(rec_db) is not model
    assert rec_db.recompute_request.distinct("accountId") == [a]


# ---- API ----


@pytest.fixture
def client(rec_db, mongo_uri, monkeypatch):
    monkeypatch.setenv("MONGODB_URI", mongo_uri)
    monkeypatch.setenv("rec_dbOMPUTE_WORKER_ENABLED", "false")
    with TestClient(app) as test_client:
        yield test_client


def test_related_api(client):
    response = client.get("/recommendations/related/1")
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 4 and set(body[0]) == {"productId", "score", "reason", "source"}
    assert 1 not in [s["productId"] for s in body]
    assert len(client.get("/recommendations/related/1?limit=2").json()) == 2
    assert client.get("/recommendations/related/999").status_code == 404
    assert client.get("/recommendations/related/1?limit=0").status_code == 422


def test_bought_together_api(client, rec_db):
    for email in ("a@example.com", "b@example.com"):
        add_order(rec_db, create_account(rec_db, email), [1, 6])
    response = client.post("/recommendations/bought-together", json={"productIds": [1, 999]})
    assert response.status_code == 200
    body = response.json()
    assert [s["productId"] for s in body] == [6]
    assert body[0]["source"] == "RELATED" and body[0]["reason"].startswith("Khách mua ")
    assert (
        client.post("/recommendations/bought-together", json={"productIds": []}).status_code == 422
    )


def test_survey_api(client):
    body = {"categoryIds": [SOCKS], "style": "TREND", "excludeProductIds": [6], "limit": 3}
    response = client.post("/recommendations/survey", json=body)
    assert response.status_code == 200
    ids = [s["productId"] for s in response.json()]
    assert ids[0] == 7 and 6 not in ids and len(ids) == 3
    assert response.json()[0]["source"] == "SURVEY"
    bad = client.post(
        "/recommendations/survey", json={"categoryIds": [1], "priceMin": 5, "priceMax": 1}
    )
    assert bad.status_code == 422
    assert client.post("/recommendations/survey", json={"categoryIds": []}).status_code == 422
    assert (
        client.post("/recommendations/survey", json={"categoryIds": [1], "style": "X"}).status_code
        == 422
    )


def test_api_without_products_is_unavailable(client, rec_db):
    rec_db.product_variant.delete_many({})
    rec_db.product.delete_many({})
    assert client.get("/recommendations/related/1").status_code == 503


# ---- đánh giá ngoại tuyến ----


def test_evaluate_prints_scores(rec_db, capsys):
    for i in range(4):
        a = create_account(rec_db, f"k{i}@test.vn")
        add_order(rec_db, a, [1], at=NOW - timedelta(days=20))
        add_order(rec_db, a, [6], at=NOW - timedelta(days=5))
    b = create_account(rec_db, "b@test.vn")
    add_survey(rec_db, b, [SOCKS], "TREND")
    add_order(rec_db, b, [7])
    assert evaluate.main(["--grid"], db=rec_db) == 0
    out = capsys.readouterr().out
    assert "Khách có hành vi: 4 ca; khởi động lạnh: 1 ca" in out
    assert "| Hybrid (mặc định) | 4 | 1.000 |" in out
    assert "| Nội dung | Mua cùng |" in out
    assert "| Hybrid, không ưu tiên gần đây | 4 |" in out
    assert "| Xem gần đây (không mô hình) | 4 |" in out
    assert "| β | Bán rã (ngày) |" in out
    assert "| w_i | Tỷ lệ trúng |" in out
    assert "| Loại hàng quan tâm | 4 |" in out


def test_split_and_scores():
    first = evaluate.Order(1, 10, NOW - timedelta(days=9), "DELIVERED", {1: 1})
    last = evaluate.Order(2, 10, NOW, "DELIVERED", {1: 1, 2: 2})
    single = evaluate.Order(3, 11, NOW, "DELIVERED", {3: 1})
    # Lượt xem 1 ngày trước đơn cuối thuộc phiên mua (SESSION_GAP 48 giờ): bỏ, tránh rò rỉ nhãn.
    views = {10: [(5, NOW - timedelta(days=3)), (2, NOW - timedelta(days=1))]}
    dataset = evaluate.split([first, last, single], views, {})
    (case,) = dataset.behaviour
    assert case.targets == {2} and case.signals.purchased == {1}
    assert case.signals.viewed == {5}
    assert case.signals.now == NOW
    assert case.signals.last_at == {1: NOW - timedelta(days=9), 5: NOW - timedelta(days=3)}
    assert evaluate._recently_viewed(case) == [5]
    assert dataset.train_sold == {1: 1, 3: 1}
    # Lượt xem trong phiên mua bị giấu cũng không vào độ phổ biến của "loại hàng quan tâm".
    assert dataset.train_views == {5: 1}
    assert dataset.cold_start == []

    scores = evaluate.score_lists([case], lambda c: [7, 2], catalog_size=4, k=2)
    assert scores.hit_rate == 1 and scores.recall == 1 and scores.precision == 0.5
    assert scores.ndcg == pytest.approx(1 / 1.585, rel=1e-3)
    assert scores.coverage == 0.5
