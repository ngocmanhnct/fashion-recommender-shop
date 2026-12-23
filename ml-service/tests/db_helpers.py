"""Hàm tiện ích cho test cần CSDL: ghi tài khoản, sản phẩm, đơn hàng... như backend ghi.

Thời điểm truyền vào là giờ Việt Nam (như mô hình dùng), đổi sang UTC khi ghi.
"""

import json
import uuid
from collections.abc import Iterable
from datetime import datetime, timedelta

from pymongo.database import Database

from app.clock import local_now, to_utc, utc_now
from app.db import next_id
from app.recompute.queue import enqueue
from app.simulation.writer import refresh_product_totals
from tests.conftest import API_DIR


def create_account(db: Database, email: str, **fields) -> int:
    """Thêm 1 tài khoản, mặc định là khách."""
    account_id = next_id(db, "account")
    now = utc_now()
    db.account.insert_one(
        {
            "_id": account_id,
            "email": email,
            "passwordHash": "x",
            "fullName": "Khách test",
            "gender": None,
            "birthdate": None,
            "role": "CUSTOMER",
            "lockVersion": 0,
            "createdAt": now,
            "updatedAt": now,
            **fields,
        }
    )
    return account_id


def request_recompute(db: Database, account_id: int, task_type: str, delay_ms: int = 0) -> None:
    """Ghi (gộp) yêu cầu tính lại như backend."""
    enqueue(db, [(account_id, task_type)], utc_now() + timedelta(milliseconds=delay_ms))


def add_names(db: Database, collection: str, names: dict[int, str]) -> None:
    """Thêm danh mục hoặc thương hiệu theo mã."""
    db[collection].insert_many(
        {"_id": i, "name": name, "nameKey": name.lower()} for i, name in names.items()
    )


def add_product(
    db: Database,
    product_id: int,
    category_id: int,
    brand_id: int | None,
    name: str,
    variants: Iterable[tuple[int, int, int, str | None]],
    **fields,
) -> None:
    """Thêm sản phẩm và các biến thể (mã, giá, tồn kho, giá trị phân loại)."""
    now = utc_now()
    rows = [
        {
            "_id": vid,
            "productId": product_id,
            "option1Value": option,
            "option2Value": None,
            "optionKey": option or "",
            "price": price,
            "stock": stock,
            "skuCode": None,
            "createdAt": now,
            "updatedAt": now,
        }
        for vid, price, stock, option in variants
    ]
    db.product_variant.insert_many(rows)
    db.product.insert_one(
        {
            "_id": product_id,
            "categoryId": category_id,
            "brandId": brand_id,
            "name": name,
            "description": None,
            "deletedAt": None,
            "minPrice": min(r["price"] for r in rows),
            "inStock": any(r["stock"] > 0 for r in rows),
            "soldCount": 0,
            "ratingCount": 0,
            "ratingSum": 0,
            "ratingAverage": None,
            "createdAt": now,
            "updatedAt": now,
            **fields,
        }
    )


def add_order(
    db: Database,
    account_id: int,
    product_ids: Iterable[int] = (),
    at: datetime | None = None,
    status: str = "DELIVERED",
    total: int = 100_000,
) -> int:
    """Thêm đơn, mỗi sản phẩm 1 món giá 1.000đ; cập nhật số đã bán như backend."""
    order_id = next_id(db, "orders")
    items = [
        {
            "_id": next_id(db, "order_item"),
            "variantId": pid,
            "productId": pid,
            "productNameSnapshot": "x",
            "variantLabelSnapshot": None,
            "unitPriceSnapshot": 1000,
            "quantity": 1,
            "lineTotal": 1000,
        }
        for pid in product_ids
    ]
    created_at = to_utc(at or local_now())
    db.orders.insert_one(
        {
            "_id": order_id,
            "accountId": account_id,
            "status": status,
            "idempotencyKey": str(uuid.uuid4()),
            "totalAmount": total,
            "items": items,
            "createdAt": created_at,
            "updatedAt": created_at,
        }
    )
    refresh_product_totals(db, {i["productId"] for i in items})
    return order_id


def set_order_status(db: Database, account_id: int, status: str) -> None:
    """Đổi trạng thái mọi đơn của khách như backend."""
    db.orders.update_many(
        {"accountId": account_id}, {"$set": {"status": status, "updatedAt": utc_now()}}
    )
    products = db.orders.distinct("items.productId", {"accountId": account_id})
    refresh_product_totals(db, products)


def add_views(db: Database, account_id: int, product_ids: Iterable[int], at: datetime) -> None:
    """Thêm lượt xem lúc `at`."""
    for pid in product_ids:
        db.product_view_log.insert_one(
            {
                "_id": next_id(db, "product_view_log"),
                "accountId": account_id,
                "productId": pid,
                "viewedAt": to_utc(at),
            }
        )


def add_survey(
    db: Database, account_id: int, category_ids: Iterable[int], style: str, brand_id=None
) -> None:
    """Thêm kết quả khảo sát đã hoàn thành và sở thích rút ra từ đó."""
    db.survey_result.insert_one(
        {
            "_id": account_id,
            "status": "COMPLETED",
            "style": style,
            "gender": None,
            "updatedAt": utc_now(),
        }
    )
    for cid in category_ids:
        db.user_preference.insert_one(
            {
                "_id": next_id(db, "user_preference"),
                "accountId": account_id,
                "categoryId": cid,
                "brandId": brand_id,
                "priceMin": 0,
                "priceMax": None,
            }
        )


def seed_survey_tree(db: Database) -> None:
    """Nạp cây khảo sát thật của backend (api/seed/survey-tree.json) như survey-seed.ts."""
    tree = json.loads((API_DIR / "seed/survey-tree.json").read_text(encoding="utf-8"))
    db.survey_question.insert_many(
        {
            "_id": q["id"],
            **{k: v for k, v in q.items() if k != "id"},
            "options": [o for o in tree["options"] if o["questionId"] == q["id"]],
        }
        for q in tree["questions"]
    )
