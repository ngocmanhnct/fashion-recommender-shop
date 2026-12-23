"""Đọc dữ liệu cho mô hình gợi ý từ MongoDB (chỉ đọc; collection `recommendation` ghi ở
`store.py`).

Thời điểm đọc lên đổi sang giờ Việt Nam không kèm múi giờ (`clock.to_local`), nên mọi `now` truyền
vào các hàm ở đây cũng là giờ Việt Nam.
"""

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

from app.clock import to_local, to_utc
from app.recommendation.features import CatalogItem
from app.recommendation.gender import product_gender

VIEW_WINDOW_DAYS = 30
"""Lượt xem trong 30 ngày gần nhất mới được tính (BR-19)."""

MIN_VIEWED_PRODUCTS = 5
"""Ngưỡng BR-19: xem ít nhất 5 sản phẩm khác nhau trong 30 ngày."""


@dataclass(frozen=True)
class ProductStats:
    """Thông tin thay đổi thường xuyên của 1 sản phẩm đang bán."""

    price: int
    in_stock: bool
    sold: int
    rating: float | None
    rating_count: int = 0
    views: int = 0
    """Số lượt xem (mọi khách), cho độ phổ biến trong danh mục của int(j)."""


@dataclass(frozen=True)
class SurveyProfile:
    """Sở thích từ khảo sát (collection `user_preference`, `survey_result`) hoặc từ backend gửi sang."""

    category_ids: tuple[int, ...]
    brand_id: int | None
    price_min: int
    price_max: int | None
    style: str | None
    min_rating: float | None = None
    gender: str | None = None
    """MALE / FEMALE: chỉ gợi ý đồ của giới tính này và đồ dùng chung; None = không lọc."""
    keywords: str | None = None
    """Từ khóa gu và dịp sử dụng đã chọn, cách nhau bằng dấu cách."""
    answered_at: datetime | None = None
    """Lần làm (hoặc làm lại) khảo sát gần nhất; None thì không tính độ mới của khảo sát."""


@dataclass
class UserSignals:
    """Tương tác của 1 tài khoản, mỗi sản phẩm lấy loại tương tác mạnh nhất."""

    account_id: int
    purchased: set[int] = field(default_factory=set)
    cart: set[int] = field(default_factory=set)
    wishlist: set[int] = field(default_factory=set)
    viewed: set[int] = field(default_factory=set)
    delivered_orders: int = 0
    survey: SurveyProfile | None = None
    last_at: dict[int, datetime] = field(default_factory=dict)
    """Mã sản phẩm → lần tương tác gần nhất (mua, thêm giỏ, thích, xem), để ưu tiên việc vừa làm."""
    now: datetime | None = None
    """Thời điểm tính gợi ý, cùng giờ với `last_at`; None thì không ưu tiên theo thời gian."""
    purchased_at: dict[int, datetime] = field(default_factory=dict)
    """Mã sản phẩm đã mua → lần mua gần nhất (đặc trưng của mô hình xếp hạng)."""
    age: int | None = None
    """Tuổi (theo ngày sinh khách khai), None nếu không rõ."""

    def touch(self, product_id: int, at: datetime | None) -> None:
        """Ghi nhận 1 lần tương tác với sản phẩm, giữ thời điểm muộn nhất."""
        if at is not None and (product_id not in self.last_at or at > self.last_at[product_id]):
            self.last_at[product_id] = at

    def buy(self, product_id: int, at: datetime | None) -> None:
        """Ghi nhận 1 lần mua sản phẩm (đơn khác CANCELLED), giữ lần mua muộn nhất."""
        self.purchased.add(product_id)
        self.touch(product_id, at)
        if at is not None and (
            product_id not in self.purchased_at or at > self.purchased_at[product_id]
        ):
            self.purchased_at[product_id] = at

    @property
    def has_enough_behaviour(self) -> bool:
        """Ngưỡng BR-19: có ít nhất 1 đơn Đã giao, hoặc đã xem ít nhất 5 sản phẩm trong 30 ngày."""
        return self.delivered_orders >= 1 or len(self.viewed) >= MIN_VIEWED_PRODUCTS


@dataclass(slots=True)
class Order:
    """1 đơn khác CANCELLED. `slots` bớt khoảng 40 byte mỗi đơn: toàn bộ dữ liệu H&M có hơn 9 triệu
    đơn."""

    id: int
    account_id: int
    created_at: datetime
    status: str
    products: dict[int, int] = field(default_factory=dict)
    """Mã sản phẩm → số lượng."""


def load_orders(db: Database) -> list[Order]:
    """Mọi đơn khác CANCELLED kèm sản phẩm, theo thời gian đặt."""
    rows = db.orders.find(
        {"status": {"$ne": "CANCELLED"}},
        {"accountId": 1, "createdAt": 1, "status": 1, "items.productId": 1, "items.quantity": 1},
    )
    orders = []
    for row in rows:
        order = Order(
            int(row["_id"]), int(row["accountId"]), to_local(row["createdAt"]), row["status"]
        )
        for item in row["items"]:
            product_id = int(item["productId"])
            order.products[product_id] = order.products.get(product_id, 0) + int(item["quantity"])
        if order.products:
            orders.append(order)
    orders.sort(key=lambda o: (o.created_at, o.id))
    return orders


def purchase_pairs(orders: Iterable[Order]) -> list[tuple[int, int]]:
    """Các cặp (tài khoản, sản phẩm) đã mua, mỗi cặp 1 lần: dữ liệu cho "hay mua cùng"."""
    return sorted({(o.account_id, p) for o in orders for p in o.products})


def sales_of(orders: Iterable[Order]) -> list[tuple[int, datetime, int, int]]:
    """Lượt bán: (sản phẩm, lúc đặt, số lượng, tài khoản người mua), cho điểm "đang bán chạy" (tính
    tại thời điểm gợi ý, chỉ dùng TRENDING_WINDOW_DAYS ngày trước đó) và số liệu bán hàng của mô
    hình xếp hạng."""
    return [(p, o.created_at, q, o.account_id) for o in orders for p, q in o.products.items()]


def age_on(birthdate: date | None, today: date) -> int | None:
    """Số tuổi tròn vào ngày `today`; None nếu không có ngày sinh."""
    if birthdate is None:
        return None
    return (
        today.year - birthdate.year - ((today.month, today.day) < (birthdate.month, birthdate.day))
    )


def _parse_date(value: str | None) -> date | None:
    """Ngày sinh lưu dạng chuỗi YYYY-MM-DD."""
    return None if value is None else date.fromisoformat(value)


def load_ages(db: Database, now: datetime) -> dict[int, int]:
    """Tuổi của các tài khoản Khách hàng có khai ngày sinh."""
    rows = db.account.find({"role": "CUSTOMER", "birthdate": {"$ne": None}}, {"birthdate": 1})
    ages = {int(r["_id"]): age_on(_parse_date(r["birthdate"]), now.date()) for r in rows}
    return {account_id: age for account_id, age in ages.items() if age is not None and age > 0}


ON_SALE = {"deletedAt": None, "minPrice": {"$ne": None}}
"""Sản phẩm chưa xóa mềm và có biến thể."""


def load_catalog(db: Database) -> list[CatalogItem]:
    """Mọi sản phẩm đang bán, kèm giá thấp nhất của các biến thể (backend ghi sẵn `minPrice`)."""
    categories = {int(c["_id"]): c["name"] for c in db.category.find({}, {"name": 1})}
    rows = db.product.find(
        ON_SALE, {"categoryId": 1, "brandId": 1, "name": 1, "description": 1, "minPrice": 1}
    ).sort("_id", ASCENDING)
    return [
        CatalogItem(
            int(r["_id"]),
            int(r["categoryId"]),
            None if r.get("brandId") is None else int(r["brandId"]),
            r["name"],
            r.get("description") or "",
            int(r["minPrice"]),
            product_gender(categories[int(r["categoryId"])], r["name"]),
        )
        for r in rows
    ]


def load_stats(db: Database) -> dict[int, ProductStats]:
    """Giá, còn hàng, số đã bán (đơn khác CANCELLED), điểm đánh giá (backend ghi sẵn trên sản phẩm)
    và số lượt xem của sản phẩm đang bán."""
    views = {
        int(r["_id"]): int(r["n"])
        for r in db.product_view_log.aggregate(
            [{"$group": {"_id": "$productId", "n": {"$sum": 1}}}]
        )
    }
    rows = db.product.find(
        ON_SALE,
        {"minPrice": 1, "inStock": 1, "soldCount": 1, "ratingAverage": 1, "ratingCount": 1},
    )
    return {
        int(r["_id"]): ProductStats(
            price=int(r["minPrice"]),
            in_stock=bool(r["inStock"]),
            sold=int(r["soldCount"]),
            rating=None if r["ratingAverage"] is None else float(r["ratingAverage"]),
            rating_count=int(r["ratingCount"]),
            views=views.get(int(r["_id"]), 0),
        )
        for r in rows
    }


def signature(db: Database) -> tuple:
    """Dấu hiệu sản phẩm hay đơn hàng đã đổi.

    Đổi giá, tồn kho, đánh giá hay biến thể đều làm backend ghi lại số tóm tắt trên sản phẩm (kèm
    `updatedAt`), nên chỉ cần nhìn 2 collection này.
    """
    result = []
    for collection in (db.product, db.orders):
        latest = collection.find_one({}, {"updatedAt": 1}, sort=[("updatedAt", DESCENDING)])
        result += [collection.estimated_document_count(), latest and latest.get("updatedAt")]
    return tuple(result)


def load_signals(db: Database, account_id: int, now: datetime) -> UserSignals | None:
    """Tương tác của 1 tài khoản Khách hàng; None nếu không có tài khoản Khách hàng này.

    `now` là giờ Việt Nam không kèm múi giờ.
    """
    account = db.account.find_one({"_id": account_id}, {"role": 1, "birthdate": 1})
    if account is None or account["role"] != "CUSTOMER":
        return None
    age = age_on(_parse_date(account.get("birthdate")), now.date())
    signals = UserSignals(account_id, now=now, age=age if age is not None and age > 0 else None)
    for order in db.orders.find(
        {"accountId": account_id, "status": {"$ne": "CANCELLED"}},
        {"status": 1, "createdAt": 1, "items.productId": 1},
    ):
        signals.delivered_orders += order["status"] == "DELIVERED"
        for item in order["items"]:
            signals.buy(int(item["productId"]), to_local(order["createdAt"]))
    lines = {
        r["variantId"]: r["updatedAt"]
        for r in db.cart_item.find({"accountId": account_id}, {"variantId": 1, "updatedAt": 1})
    }
    for variant in db.product_variant.find({"_id": {"$in": list(lines)}}, {"productId": 1}):
        signals.cart.add(int(variant["productId"]))
        signals.touch(int(variant["productId"]), to_local(lines[variant["_id"]]))
    for row in db.wishlist_item.find({"accountId": account_id}, {"productId": 1, "createdAt": 1}):
        signals.wishlist.add(int(row["productId"]))
        signals.touch(int(row["productId"]), to_local(row["createdAt"]))
    since = to_utc(now - timedelta(days=VIEW_WINDOW_DAYS))
    for row in db.product_view_log.find(
        {"accountId": account_id, "viewedAt": {"$gte": since}}, {"productId": 1, "viewedAt": 1}
    ):
        signals.viewed.add(int(row["productId"]))
        signals.touch(int(row["productId"]), to_local(row["viewedAt"]))
    signals.survey = load_survey(db, account_id)
    return signals


def load_survey(db: Database, account_id: int) -> SurveyProfile | None:
    """Sở thích của lần làm khảo sát gần nhất; None nếu chưa làm hoặc đã bỏ qua."""
    result = db.survey_result.find_one({"_id": account_id, "status": "COMPLETED"})
    if result is None:
        return None
    rows = list(db.user_preference.find({"accountId": account_id}).sort("categoryId", ASCENDING))
    if not rows:
        return None
    first = rows[0]
    brand_id, price_max, min_rating = (
        first.get("brandId"),
        first.get("priceMax"),
        result.get("minRating"),
    )
    return SurveyProfile(
        category_ids=tuple(int(r["categoryId"]) for r in rows),
        brand_id=None if brand_id is None else int(brand_id),
        price_min=int(first["priceMin"]),
        price_max=None if price_max is None else int(price_max),
        style=result.get("style"),
        min_rating=None if min_rating is None else float(min_rating),
        gender=result.get("gender"),
        keywords=result.get("keywords"),
        answered_at=to_local(result["updatedAt"]),
    )


def load_brand_names(db: Database) -> dict[int, str]:
    """Tên thương hiệu theo mã, để ghi lý do gợi ý."""
    return {int(b["_id"]): b["name"] for b in db.brand.find({}, {"name": 1})}
