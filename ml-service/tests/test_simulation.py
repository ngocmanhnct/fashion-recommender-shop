import json
import re
from collections import Counter
from datetime import datetime, timedelta

import bcrypt
import pytest
from pymongo.errors import OperationFailure

from app.clock import utc_now
from app.simulation import writer
from app.simulation.__main__ import main, parse_args
from app.simulation.catalog import Product, Variant, build_catalog, category_gender, variant_label
from app.simulation.generator import (
    FREE_SHIPPING_THRESHOLD,
    OCCASION_CATEGORIES,
    SHIPPING_FEE,
    Generator,
)
from app.simulation.personas import (
    DEMO_ACCOUNTS,
    PERSONAS,
    assign_personas,
    random_phone,
)
from tests.conftest import API_DIR
from tests.db_helpers import add_names, add_order, add_product, create_account, seed_survey_tree

NOW = datetime(2026, 10, 26, 12)
DEMO_PASSWORD = "demo-test-123"

# Danh mục nhỏ cho test: tên trùng danh mục mẫu để khớp cây khảo sát (V5).
CATEGORIES = {
    1: "Giày thể thao nam",
    2: "Giày thể thao nữ",
    3: "Vớ nam",
    4: "Vớ nữ",
    5: "Balo laptop",
    6: "Vali",
    7: "Túi xách nữ",
    8: "Kính mát",
}
OCCASIONS = {
    "SCHOOL": ["Balo laptop", "Giày thể thao nam", "Giày thể thao nữ", "Vớ nam", "Vớ nữ"],
    "SPORT": ["Giày thể thao nam", "Giày thể thao nữ", "Vớ nam", "Vớ nữ"],
    "TRAVEL": ["Vali", "Kính mát"],
    "WORK": ["Túi xách nữ"],
    "OUTING": ["Kính mát"],
}


def make_products() -> list[Product]:
    products = []
    variant_id = 1
    for cid in CATEGORIES:
        for k in range(6):
            pid = cid * 100 + k
            variants = []
            for size in ("39", "40") if k % 2 == 0 else (None,):
                stock = 0 if (k == 5 and size in ("40", None)) else 10
                variants.append(Variant(variant_id, 50_000 * (k + 1) * cid, stock, size))
                variant_id += 1
            products.append(Product(pid, f"Sản phẩm {pid}", cid, 1 + k % 3, variants))
    return products


@pytest.fixture
def catalog():
    return build_catalog(dict(CATEGORIES), make_products(), seed=7)


@pytest.fixture
def customers(catalog):
    return Generator(catalog, OCCASIONS, NOW, seed=7).generate(60)


# ---------------------------------------------------------------------------------------------
# Hàm nhỏ, kiểu khách
# ---------------------------------------------------------------------------------------------


def test_category_gender_and_variant_label():
    assert category_gender("Giày thể thao nam") == "MALE"
    assert category_gender("Sandal nữ") == "FEMALE"
    # Tên tách dấu (NFD) vẫn nhận ra là đồ nữ.
    assert category_gender("Sandal nu\u031b\u0303") == "FEMALE"
    assert category_gender("Vali") is None
    assert variant_label(None, None) is None
    assert variant_label("Đen", None) == "Đen"
    assert variant_label("Đen", "42") == "Đen – 42"


def test_personas_shares_and_assignment():
    assert sum(p.share for p in PERSONAS.values()) == pytest.approx(1.0)
    labels = assign_personas(300, seed=1)
    assert len(labels) == 300
    assert labels == assign_personas(300, seed=1)
    assert labels != assign_personas(300, seed=2)
    counts = Counter(labels)
    for code, persona in PERSONAS.items():
        assert abs(counts[code] - persona.share * 300) < 1
    assert assign_personas(0, seed=1) == []
    assert len(assign_personas(7, seed=1)) == 7


def test_random_phone_matches_backend_pattern():
    import random
    import re

    rng = random.Random(1)
    assert all(re.fullmatch(r"0\d{9,10}", random_phone(rng)) for _ in range(50))


def test_demo_accounts_have_unique_emails():
    emails = [d.email for d in DEMO_ACCOUNTS]
    assert len(set(emails)) == len(emails)
    assert all(e.endswith("@mophong.test") for e in emails)


# ---------------------------------------------------------------------------------------------
# Sinh dữ liệu trong bộ nhớ
# ---------------------------------------------------------------------------------------------


def test_generation_is_deterministic(catalog):
    def snapshot(seed):
        result = Generator(catalog, OCCASIONS, NOW, seed=seed).generate(20)
        return [(c.email, c.persona, len(c.orders), len(c.views)) for c in result]

    first, again, other = snapshot(3), snapshot(3), snapshot(4)
    assert first == again
    assert first != other


def test_empty_catalog_is_rejected():
    with pytest.raises(ValueError, match="Chưa có sản phẩm"):
        Generator(build_catalog({}, [], 1), OCCASIONS, NOW, seed=1)


def test_activity_happens_after_sign_up_and_before_now(customers):
    for c in customers:
        times = [t for _, t in c.views] + [t for _, t in c.cart_events]
        times += [o.created_at for o in c.orders] + [o.updated_at for o in c.orders]
        times += [t for _, t in c.wishlist] + [t for *_, t in c.cart]
        times += [r.created_at for o in c.orders for r in o.reviews]
        assert all(c.created_at <= t <= NOW for t in times), c.email
        assert c.created_at >= NOW - timedelta(days=401)


def test_orders_follow_shop_rules(customers):
    orders = [o for c in customers for o in c.orders]
    assert orders
    for order in orders:
        expected_fee = 0 if order.subtotal >= FREE_SHIPPING_THRESHOLD else SHIPPING_FEE
        assert order.shipping_fee == expected_fee
        assert order.items and len({i.product.id for i in order.items}) == len(order.items)
        age = NOW - order.created_at
        if age > timedelta(days=4):
            assert order.status in ("DELIVERED", "CANCELLED")
        else:
            assert order.status in ("PENDING", "PROCESSING", "SHIPPING")
        if order.status == "CANCELLED":
            assert order.payment_method == "COD"
        if order.payment_method == "ONLINE":
            assert order.paid_at is not None and order.transaction_no
        else:
            assert order.paid_at is None
        if order.reviews:
            assert order.status == "DELIVERED"
    assert len({o.idempotency_key for o in orders}) == len(orders)


def test_each_product_is_reviewed_once_and_cart_is_in_stock(customers):
    for c in customers:
        reviewed = [o.items[r.item_index].product.id for o in c.orders for r in o.reviews]
        assert len(reviewed) == len(set(reviewed))
        assert all(v.stock > 0 for v, _, _ in c.cart)
        assert len({pid for pid, _ in c.wishlist}) == len(c.wishlist)
        assert all(1 <= r.rating <= 5 for o in c.orders for r in o.reviews)


def test_customers_buy_from_categories_of_their_gender(customers, catalog):
    for c in customers:
        for order in c.orders:
            for item in order.items:
                gender = category_gender(catalog.categories[item.product.category_id])
                assert gender in (None, c.gender) or c.gender == "OTHER"


def test_personas_differ_in_recency_frequency_and_money(customers):
    def stats(code):
        group = [c for c in customers if c.persona == code and not c.demo]
        orders = [len(c.orders) for c in group]
        money = [sum(o.subtotal for o in c.orders) for c in group]
        return sum(orders) / len(group), sum(money) / len(group)

    assert stats("VIP")[0] > stats("LOYAL")[0] > stats("CHURNED")[0]
    assert stats("VIP")[1] > stats("SAVER")[1]
    for c in customers:
        if c.persona == "CHURNED" and c.orders:
            assert NOW - c.orders[-1].created_at >= timedelta(days=239)
        if c.persona == "BROWSER":
            assert not c.orders and c.views


def test_demo_accounts_match_their_story(customers):
    demo = {c.email.split("@")[0]: c for c in customers if c.demo}
    assert set(demo) == {d.local_part for d in DEMO_ACCOUNTS}
    assert len(demo["demo.vip"].orders) >= 10
    assert demo["demo.chixem"].views and demo["demo.chixem"].cart and not demo["demo.chixem"].orders
    for name in ("demo.moi", "demo.khaosat"):
        assert not demo[name].views and not demo[name].orders and not demo[name].cart
        assert NOW - demo[name].created_at < timedelta(days=2)
    # Không có hàm đi khảo sát (không CSDL) thì "đã làm" thành "bỏ qua".
    assert demo["demo.vip"].survey.status == "SKIPPED"
    assert demo["demo.moi"].survey is None


# ---------------------------------------------------------------------------------------------
# Ghi vào CSDL
# ---------------------------------------------------------------------------------------------


@pytest.fixture
def sim_db(db, monkeypatch):
    """CSDL test có danh mục nhỏ (cùng tên danh mục với dữ liệu mẫu) và cây khảo sát thật."""
    monkeypatch.setenv("SIM_DEMO_PASSWORD", DEMO_PASSWORD)
    add_names(db, "category", CATEGORIES)
    add_names(db, "brand", {i: f"Hiệu {i}" for i in (1, 2, 3)})
    for p in make_products():
        variants = [(v.id, v.price, v.stock, v.label) for v in p.variants]
        add_product(db, p.id, p.category_id, p.brand_id, p.name, variants)
    # Sản phẩm đã xóa mềm: không được xuất hiện trong dữ liệu mô phỏng.
    add_product(db, 9999, 1, None, "Đã xóa", [(9999, 1000, 5, None)], deletedAt=utc_now())
    seed_survey_tree(db)
    return db


def test_main_writes_data_and_rerun_replaces_it(sim_db, capsys):
    real = create_account(sim_db, "that@test.vn")

    assert main(["--customers", "40", "--seed", "5"], db=sim_db) == 0
    first = writer.summary(sim_db)
    assert first["account"] == 40 + len(DEMO_ACCOUNTS)
    for table in ("orders", "product_view_log", "product_event_log", "review", "survey_result"):
        assert first[table] > 0, table
    out = capsys.readouterr().out
    assert "mật khẩu SIM_DEMO_PASSWORD" in out and "demo.vip@mophong.test" in out

    assert main(["--customers", "40", "--seed", "5"], db=sim_db) == 0
    assert writer.summary(sim_db)["account"] == first["account"]
    assert "Đã xóa 46 tài khoản" in capsys.readouterr().out

    assert main(["--reset-only"], db=sim_db) == 0
    assert all(n == 0 for n in writer.summary(sim_db).values())
    assert sim_db.account.distinct("_id") == [real]


def test_written_rows_are_consistent(sim_db):
    assert main(["--customers", "40", "--seed", "9"], db=sim_db) == 0
    orders = {o["_id"]: o for o in sim_db.orders.find()}
    for o in orders.values():
        assert sum(i["lineTotal"] for i in o["items"]) == o["subtotalAmount"]
        assert o["totalAmount"] == o["subtotalAmount"] + o["shippingFee"]
        if o["paymentMethod"] == "ONLINE":
            # Mã tham chiếu bắt đầu bằng mã đơn; đơn COD không có trạng thái thanh toán.
            assert o["paymentStatus"] == "PAID" and o["paymentTxnRef"].startswith(str(o["_id"]))
        else:
            assert o["paymentStatus"] is None and o["paymentTxnRef"] is None
        assert (o["deliveredAt"] is not None) == (o["status"] == "DELIVERED")
    assert sim_db.product_view_log.count_documents({"productId": 9999}) == 0
    # Đánh giá trỏ đúng dòng đơn đã giao của chính khách đó.
    for r in sim_db.review.find():
        order = orders[r["orderId"]]
        item = next(i for i in order["items"] if i["_id"] == r["orderItemId"])
        assert order["accountId"] == r["accountId"] and order["status"] == "DELIVERED"
        assert item["productId"] == r["productId"]
    # Yêu cầu tính lại: gợi ý cho mọi khách, phân nhóm cho khách có đơn đã giao.
    tasks = Counter(r["taskType"] for r in sim_db.recompute_request.find())
    assert tasks["RECOMMENDATION"] == 40 + len(DEMO_ACCOUNTS)
    delivered = {o["accountId"] for o in orders.values() if o["status"] == "DELIVERED"}
    assert tasks["SEGMENT_ASSIGN"] == len(delivered)


def test_product_totals_include_real_and_simulated_orders(sim_db):
    """Số đã bán, điểm đánh giá lưu sẵn trên sản phẩm phải khớp đơn hàng và quay về như cũ khi xóa
    dữ liệu mô phỏng."""
    real = create_account(sim_db, "that@test.vn")
    add_order(sim_db, real, [100, 101])
    assert main(["--customers", "40", "--seed", "9"], db=sim_db) == 0
    sold = Counter()
    for o in sim_db.orders.find({"status": {"$ne": "CANCELLED"}}):
        for i in o["items"]:
            sold[i["productId"]] += i["quantity"]
    ratings = {}
    for r in sim_db.review.find():
        ratings.setdefault(r["productId"], []).append(r["rating"])
    assert sold and ratings
    for p in sim_db.product.find():
        stars = ratings.get(p["_id"], [])
        assert p["soldCount"] == sold[p["_id"]]
        assert (p["ratingCount"], p["ratingSum"]) == (len(stars), sum(stars))
        if stars:
            assert p["ratingAverage"] == pytest.approx(sum(stars) / len(stars), abs=0.051)

    assert main(["--reset-only"], db=sim_db) == 0
    left = {p["_id"]: p["soldCount"] for p in sim_db.product.find({"soldCount": {"$gt": 0}})}
    assert left == {100: 1, 101: 1}
    assert sim_db.product.count_documents({"ratingCount": {"$gt": 0}}) == 0


def test_failed_write_keeps_the_old_data(sim_db, monkeypatch):
    assert main(["--customers", "5", "--seed", "1"], db=sim_db) == 0
    before = writer.summary(sim_db)

    def broken(*args, **kwargs):
        raise OperationFailure("hỏng giữa chừng")

    monkeypatch.setattr(writer, "refresh_product_totals", broken)
    assert main(["--customers", "9", "--seed", "2"], db=sim_db) == 1
    assert writer.summary(sim_db) == before


DETAIL_QUESTIONS = {"NC", "FC", "CF", "SM", "SF", "BS"}


def test_survey_results_follow_the_question_tree(sim_db):
    assert main(["--customers", "40", "--seed", "11"], db=sim_db) == 0
    names = {c["_id"]: c["name"] for c in sim_db.category.find()}
    results = list(sim_db.survey_result.find({"status": "COMPLETED"}))
    assert results
    for r in results:
        full = [a["questionCode"] for a in r["answers"]]
        # Câu chi tiết theo loại đồ hỏi ngay sau câu loại đồ, trước câu gu.
        details = [c for c in full if c in DETAIL_QUESTIONS]
        assert full[2 : 2 + len(details)] == details
        path = [c for c in full if c not in DETAIL_QUESTIONS]
        # Đồ nam: loại đồ N1, gu AM; đồ nữ: F1, AF; rồi dịp sử dụng và điều quan trọng nhất.
        expected = ["N1", "AM"] if r["gender"] == "MALE" else ["F1", "AF"]
        assert path[:5] == ["Q1", *expected, "Q2", "Q3"]
        assert path[-1] in ("P1", "S2")
        assert r["keywords"]  # mọi dịp sử dụng đều có từ khóa
        other = {"MALE": "FEMALE", "FEMALE": "MALE"}[r["gender"]]
        chosen = sim_db.user_preference.distinct("categoryId", {"accountId": r["_id"]})
        assert all(category_gender(names[c]) != other for c in chosen)
        assert r["style"] in ("SAVER", "BRAND", "QUALITY", "TREND")


def test_demo_password_is_a_bcrypt_hash(sim_db):
    assert main(["--customers", "3"], db=sim_db) == 0
    hashes = {a["email"]: a["passwordHash"] for a in sim_db.account.find()}
    demo = hashes["demo.vip@mophong.test"]
    assert demo.startswith("$2b$12$")
    assert bcrypt.checkpw(DEMO_PASSWORD.encode(), demo.encode())
    # Khách thường không đăng nhập được bằng mật khẩu demo.
    assert not bcrypt.checkpw(DEMO_PASSWORD.encode(), hashes["kh0001@mophong.test"].encode())


def test_without_demo_password_demo_accounts_cannot_log_in(sim_db, monkeypatch, capsys):
    monkeypatch.delenv("SIM_DEMO_PASSWORD")
    assert main(["--customers", "2"], db=sim_db) == 0
    assert "chưa đặt SIM_DEMO_PASSWORD" in capsys.readouterr().out
    assert main(["--customers", "2", "--no-demo"], db=sim_db) == 0
    assert writer.summary(sim_db)["account"] == 2


def test_reset_covers_every_collection_with_account_data():
    """Đọc các model của backend: collection có trường accountId, hoặc _id là mã tài khoản, đều
    phải được xóa cùng tài khoản mô phỏng."""
    by_field, by_id = set(), set()
    for file in (API_DIR / "src/modules").glob("*/*.model.ts"):
        start = 0
        source = file.read_text(encoding="utf-8")
        # Mỗi lời gọi mongoose.model kết thúc bằng tên collection; phần trước nó là lược đồ.
        for found in re.finditer(r"""'([a-z_]+)'\s*\)""", source):
            part = source[start : found.start()]
            start = found.end()
            if "mongoose.model" not in part:
                continue
            if re.search(r"accountId: \{", part):
                by_field.add(found[1])
            elif re.search(r"mã tài\s+(\* )?khoản", part):
                by_id.add(found[1])
    assert by_field == set(writer.RESET_BY_ACCOUNT_ID)
    assert by_id == set(writer.RESET_BY_ID)


def test_main_reports_errors(sim_db, broken_db, monkeypatch, capsys):
    monkeypatch.setenv("SIM_DEMO_PASSWORD", "short")
    assert main([], db=sim_db) == 2
    assert "ít nhất 8 ký tự" in capsys.readouterr().err

    monkeypatch.delenv("SIM_DEMO_PASSWORD")
    assert main([], db=broken_db) == 1
    assert "Lỗi CSDL" in capsys.readouterr().err

    sim_db.product.delete_many({})
    assert main([], db=sim_db) == 2
    assert "Chưa có sản phẩm" in capsys.readouterr().err


def test_parse_args_rejects_negative_customers():
    assert parse_args([]).customers == 300
    with pytest.raises(SystemExit):
        parse_args(["--customers", "-1"])


def test_occasion_categories_exist_in_the_seed_catalog():
    """Bản đồ dịp -> danh mục của khách mô phỏng phải khớp tên danh mục trong 1 trong 2 bộ mẫu
    (Tiki; H&M có thêm quần áo từ 04/12/2026)."""
    seeds = API_DIR / "seed"
    names = {
        p["category"]
        for name in ("tiki-catalog.json", "hm-catalog.json")
        for p in json.loads((seeds / name).read_text(encoding="utf-8"))["products"]
    }
    assert set(OCCASION_CATEGORIES) == {"SCHOOL", "WORK", "TRAVEL", "SPORT", "OUTING"}
    assert {n for v in OCCASION_CATEGORIES.values() for n in v} <= names


def test_every_occasion_still_has_categories_in_the_hm_catalog():
    """Danh mục mẫu H&M (mặc định từ 04/12/2026) thiếu vài danh mục của bộ Tiki (Balo laptop, Vali,
    Khẩu trang...): mô phỏng bỏ qua danh mục không có hàng, nhưng dịp nào cũng phải còn hàng để mua."""
    seed = API_DIR / "seed/hm-catalog.json"
    names = {p["category"] for p in json.loads(seed.read_text(encoding="utf-8"))["products"]}
    for occasion, categories in OCCASION_CATEGORIES.items():
        assert len(set(categories) & names) >= 3, occasion
