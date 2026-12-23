"""Xóa và ghi dữ liệu mô phỏng vào CSDL. Chỉ đụng các tài khoản có email `@mophong.test`.

Bản ghi đúng tên trường của backend (`api/src/modules/*/*.model.ts`); thời điểm trong dữ liệu mô
phỏng là giờ Việt Nam, đổi sang UTC lúc dựng bản ghi.
"""

import math
import re
import secrets
from collections import Counter, defaultdict
from collections.abc import Iterable

import bcrypt
from pymongo import UpdateOne
from pymongo.client_session import ClientSession
from pymongo.database import Database

from app.clock import to_utc, utc_now
from app.db import next_id
from app.recompute.queue import RECOMMENDATION, SEGMENT_ASSIGN, request_id
from app.simulation.generator import SimCustomer, SimOrder
from app.simulation.personas import EMAIL_DOMAIN

Documents = dict[str, list[dict]]
"""Tên collection → các bản ghi sẽ thêm."""

SIM_EMAIL = {"email": {"$regex": f"@{re.escape(EMAIL_DOMAIN)}$"}}

# Collection nào mới có dữ liệu của tài khoản thì thêm ở đây (test so với các model của backend).
RESET_BY_ACCOUNT_ID = (
    "review",
    "orders",
    "address",
    "cart_item",
    "wishlist_item",
    "voucher_recipient",
    "product_view_log",
    "product_event_log",
    "user_preference",
    "recommendation",
    "recompute_request",
    "password_reset_token",
)
"""Collection có trường `accountId`."""

RESET_BY_ID = ("survey_result", "segment_entry", "account_segment")
"""Collection có `_id` là mã tài khoản."""

BCRYPT_ROUNDS = 12  # cùng mức với backend, cũng là mức tối thiểu SonarQube chấp nhận


def sim_account_ids(db: Database, session: ClientSession | None = None) -> list[int]:
    """Mã các tài khoản mô phỏng đang có."""
    return [a["_id"] for a in db.account.find(SIM_EMAIL, {"_id": 1}, session=session)]


def replace(db: Database, documents: Documents, session: ClientSession) -> int:
    """Xóa mọi dữ liệu của tài khoản mô phỏng rồi thêm `documents`, trong giao dịch của `session`.

    Tính lại số đã bán, điểm đánh giá lưu sẵn trên các sản phẩm có trong dữ liệu cũ và mới. Trả về
    số tài khoản đã xóa.
    """
    ids = sim_account_ids(db, session)
    mine = {"accountId": {"$in": ids}}
    products = {
        *db.orders.distinct("items.productId", mine, session=session),
        *db.review.distinct("productId", mine, session=session),
        *(i["productId"] for o in documents.get("orders", []) for i in o["items"]),
    }
    for name in RESET_BY_ACCOUNT_ID:
        db[name].delete_many(mine, session=session)
    for name in RESET_BY_ID:
        db[name].delete_many({"_id": {"$in": ids}}, session=session)
    deleted = db.account.delete_many({"_id": {"$in": ids}}, session=session).deleted_count
    for name, rows in documents.items():
        if rows:
            db[name].insert_many(rows, session=session)
    refresh_product_totals(db, products, session)
    return deleted


def refresh_product_totals(
    db: Database, product_ids: Iterable[int], session: ClientSession | None = None
) -> None:
    """Tính lại `soldCount` (đơn khác CANCELLED) và điểm đánh giá của các sản phẩm từ đơn hàng, đánh
    giá: backend chỉ cộng dồn 2 số này theo từng thao tác nên không biết các đơn ghi thẳng."""
    ids = sorted(product_ids)
    if not ids:
        return
    sold = {
        r["_id"]: r["n"]
        for r in db.orders.aggregate(
            [
                {"$match": {"status": {"$ne": "CANCELLED"}, "items.productId": {"$in": ids}}},
                {"$unwind": "$items"},
                {"$match": {"items.productId": {"$in": ids}}},
                {"$group": {"_id": "$items.productId", "n": {"$sum": "$items.quantity"}}},
            ],
            session=session,
        )
    }
    ratings = {
        r["_id"]: (r["count"], r["sum"])
        for r in db.review.aggregate(
            [
                {"$match": {"productId": {"$in": ids}}},
                {
                    "$group": {
                        "_id": "$productId",
                        "count": {"$sum": 1},
                        "sum": {"$sum": "$rating"},
                    }
                },
            ],
            session=session,
        )
    }
    now = utc_now()
    updates = []
    for product_id in ids:
        count, total = ratings.get(product_id, (0, 0))
        # Làm tròn 1 chữ số, nửa lên, như Math.round của backend.
        average = math.floor(total / count * 10 + 0.5) / 10 if count else None
        fields = {
            "soldCount": sold.get(product_id, 0),
            "ratingCount": count,
            "ratingSum": total,
            "ratingAverage": average,
            "updatedAt": now,
        }
        updates.append(UpdateOne({"_id": product_id}, {"$set": fields}))
    db.product.bulk_write(updates, ordered=False, session=session)


def password_hash(password: str | None) -> str:
    """Mã băm BCrypt mà backend đọc được; không có mật khẩu thì băm 1 chuỗi ngẫu nhiên không ai
    biết (tài khoản tồn tại nhưng không đăng nhập được)."""
    secret = password if password else secrets.token_urlsafe(32)
    return bcrypt.hashpw(secret.encode(), bcrypt.gensalt(BCRYPT_ROUNDS)).decode()


def build(
    db: Database, customers: list[SimCustomer], demo_password: str | None = None
) -> Documents:
    """Dựng bản ghi cho khách và hoạt động của họ (chưa ghi, chỉ lấy mã số từ `counters`).

    Không trừ tồn kho (đơn mô phỏng không làm đổi danh mục, chạy lại nhiều lần vẫn như cũ). Kèm yêu
    cầu tính lại gợi ý (và phân nhóm, nếu có đơn đã giao) cho mọi khách, đến hạn ngay.
    """
    hidden_hash = password_hash(None)
    demo_hash = password_hash(demo_password) if demo_password else hidden_hash
    ids = _IdPool(db, customers)
    documents: Documents = defaultdict(list)
    for customer in customers:
        account_id = ids.take("account")
        documents["account"].append(
            _account(account_id, customer, demo_hash if customer.demo else hidden_hash)
        )
        address_id = None
        if customer.orders or customer.cart:
            address_id = ids.take("address")
            first_use = customer.orders[0].created_at if customer.orders else customer.created_at
            documents["address"].append(
                {
                    "_id": address_id,
                    "accountId": account_id,
                    "recipientName": customer.recipient_name,
                    "phone": customer.phone,
                    "addressDetail": customer.address,
                    "isDefault": True,
                    "createdAt": to_utc(first_use),
                }
            )
        for order in customer.orders:
            document = _order(ids, account_id, address_id, customer, order)
            documents["orders"].append(document)
            documents["review"] += _reviews(ids, document, order)
        _add_logs(documents, ids, account_id, customer)
        _add_survey(documents, ids, account_id, customer)
        documents["recompute_request"] += _recompute_requests(account_id, customer)
    return dict(documents)


class _IdPool:
    """Mã số cho mọi bản ghi sắp thêm, lấy 1 lần cho mỗi collection thay vì mỗi bản ghi 1 lần."""

    def __init__(self, db: Database, customers: list[SimCustomer]) -> None:
        orders = [o for c in customers for o in c.orders]
        preferences = (
            len(c.survey.outcome.category_ids)
            for c in customers
            if c.survey is not None and c.survey.outcome is not None
        )
        counts = {
            "account": len(customers),
            "address": sum(1 for c in customers if c.orders or c.cart),
            "orders": len(orders),
            "order_item": sum(len(o.items) for o in orders),
            "review": sum(len(o.reviews) for o in orders),
            "product_view_log": sum(len(c.views) for c in customers),
            "product_event_log": sum(len(c.cart_events) for c in customers),
            "cart_item": sum(len(c.cart) for c in customers),
            "wishlist_item": sum(len(c.wishlist) for c in customers),
            "user_preference": sum(preferences),
        }
        self._next = {name: next_id(db, name, n) for name, n in counts.items() if n > 0}

    def take(self, name: str) -> int:
        """Mã tiếp theo của collection `name`."""
        value = self._next[name]
        self._next[name] += 1
        return value


def _account(account_id: int, customer: SimCustomer, hashed: str) -> dict:
    return {
        "_id": account_id,
        "email": customer.email,
        "passwordHash": hashed,
        "fullName": customer.full_name,
        "gender": customer.gender,
        "birthdate": customer.birthdate.isoformat(),
        "role": "CUSTOMER",
        "lockVersion": 0,
        "createdAt": to_utc(customer.created_at),
        "updatedAt": to_utc(customer.created_at),
    }


def _order(
    ids: _IdPool, account_id: int, address_id: int | None, customer: SimCustomer, order: SimOrder
) -> dict:
    order_id = ids.take("orders")
    online = order.payment_method == "ONLINE"
    updated_at = to_utc(order.updated_at)
    return {
        "_id": order_id,
        "accountId": account_id,
        "status": order.status,
        "paymentMethod": order.payment_method,
        "paymentStatus": "PAID" if online else None,
        # Mã tham chiếu VNPay: mã đơn + giờ Việt Nam lúc tạo link (payment.service.ts).
        "paymentTxnRef": f"{order_id}{order.created_at:%Y%m%d%H%M%S}" if online else None,
        "paymentTransactionNo": order.transaction_no,
        "paidAt": None if order.paid_at is None else to_utc(order.paid_at),
        "idempotencyKey": order.idempotency_key,
        "addressId": address_id,
        "recipientNameSnapshot": customer.recipient_name,
        "phoneSnapshot": customer.phone,
        "addressDetailSnapshot": customer.address,
        "voucherId": None,
        "voucherCode": None,
        "discountAmount": 0,
        "subtotalAmount": order.subtotal,
        "shippingFee": order.shipping_fee,
        "totalAmount": order.subtotal + order.shipping_fee,
        "items": [
            {
                "_id": ids.take("order_item"),
                "variantId": item.variant.id,
                "productId": item.product.id,
                "productNameSnapshot": item.product.name,
                "variantLabelSnapshot": item.variant.label,
                "unitPriceSnapshot": item.variant.price,
                "quantity": item.quantity,
                "lineTotal": item.line_total,
            }
            for item in order.items
        ],
        "refund": None,
        "deliveredAt": updated_at if order.status == "DELIVERED" else None,
        "createdAt": to_utc(order.created_at),
        "updatedAt": updated_at,
    }


def _reviews(ids: _IdPool, document: dict, order: SimOrder) -> list[dict]:
    result = []
    for review in order.reviews:
        item = document["items"][review.item_index]
        result.append(
            {
                "_id": ids.take("review"),
                "accountId": document["accountId"],
                "productId": item["productId"],
                "orderId": document["_id"],
                "orderItemId": item["_id"],
                "variantLabel": item["variantLabelSnapshot"],
                "rating": review.rating,
                "comment": review.comment,
                "createdAt": to_utc(review.created_at),
                "updatedAt": to_utc(review.created_at),
            }
        )
    return result


def _add_logs(documents: Documents, ids: _IdPool, account_id: int, customer: SimCustomer) -> None:
    documents["product_view_log"] += [
        {
            "_id": ids.take("product_view_log"),
            "accountId": account_id,
            "productId": product_id,
            "viewedAt": to_utc(at),
        }
        for product_id, at in customer.views
    ]
    documents["product_event_log"] += [
        {
            "_id": ids.take("product_event_log"),
            "accountId": account_id,
            "productId": product_id,
            "eventType": "ADD_TO_CART",
            "placement": None,
            "source": None,
            "rankPosition": None,
            "createdAt": to_utc(at),
        }
        for product_id, at in customer.cart_events
    ]
    documents["cart_item"] += [
        {
            "_id": ids.take("cart_item"),
            "accountId": account_id,
            "variantId": variant.id,
            "quantity": quantity,
            "updatedAt": to_utc(at),
        }
        for variant, quantity, at in customer.cart
    ]
    documents["wishlist_item"] += [
        {
            "_id": ids.take("wishlist_item"),
            "accountId": account_id,
            "productId": product_id,
            "createdAt": to_utc(at),
        }
        for product_id, at in customer.wishlist
    ]


def _add_survey(documents: Documents, ids: _IdPool, account_id: int, customer: SimCustomer) -> None:
    survey = customer.survey
    if survey is None:
        return
    outcome = survey.outcome
    times = {"createdAt": to_utc(survey.at), "updatedAt": to_utc(survey.at)}
    documents["survey_result"].append(
        {
            "_id": account_id,
            "status": survey.status,
            "gender": outcome.gender if outcome else None,
            "style": outcome.style if outcome else None,
            "brandLoyalty": outcome.brand_loyalty if outcome else None,
            "minRating": outcome.min_rating if outcome else None,
            "keywords": outcome.keywords if outcome else None,
            "answers": outcome.answers if outcome else None,
            **times,
        }
    )
    documents["user_preference"] += [
        {
            "_id": ids.take("user_preference"),
            "accountId": account_id,
            "categoryId": category_id,
            "brandId": outcome.brand_id,
            "priceMin": outcome.price_min,
            "priceMax": outcome.price_max,
            **times,
        }
        for category_id in (outcome.category_ids if outcome else [])
    ]


def _recompute_requests(account_id: int, customer: SimCustomer) -> list[dict]:
    tasks = [RECOMMENDATION]
    if any(o.status == "DELIVERED" for o in customer.orders):
        tasks.append(SEGMENT_ASSIGN)
    now = utc_now()
    return [
        {
            "_id": request_id(account_id, task),
            "accountId": account_id,
            "taskType": task,
            "dueAt": now,
            "version": 1,
            "attempts": 0,
            "createdAt": now,
        }
        for task in tasks
    ]


def summary(db: Database) -> Counter:
    """Số bản ghi của khách mô phỏng trong từng collection (để test)."""
    ids = sim_account_ids(db)
    result = Counter(account=len(ids))
    for name in RESET_BY_ACCOUNT_ID:
        result[name] = db[name].count_documents({"accountId": {"$in": ids}})
    for name in RESET_BY_ID:
        result[name] = db[name].count_documents({"_id": {"$in": ids}})
    return result
