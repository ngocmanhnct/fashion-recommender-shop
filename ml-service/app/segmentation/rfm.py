"""Tính R, F, M của khách hàng từ các đơn Đã giao ("đơn hoàn tất", BR-23, BR-24).

- R (recency): số ngày từ lúc đặt đơn Đã giao gần nhất đến thời điểm tính.
- F (frequency): số đơn Đã giao.
- M (monetary): tổng `totalAmount` của các đơn Đã giao (VNĐ, đã gồm phí ship và giảm giá).
Khách chưa có đơn Đã giao không có R, F, M và không được phân nhóm (BR-24).
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import datetime

from pymongo.database import Database

from app.clock import to_local

SECONDS_PER_DAY = 86400


@dataclass(frozen=True)
class Rfm:
    """R, F, M của 1 khách tại thời điểm tính."""

    account_id: int
    recency: int
    frequency: int
    monetary: int


def recency_days(last_order_at: datetime, now: datetime) -> int:
    """Số ngày tròn từ `last_order_at` đến `now` (không âm khi đồng hồ 2 máy lệch nhau)."""
    return max(0, int((now - last_order_at).total_seconds() // SECONDS_PER_DAY))


def customer_ids(db: Database, account_ids: Iterable[int]) -> set[int]:
    """Các mã trong `account_ids` là tài khoản Khách hàng (đơn của Quản trị viên không tính)."""
    rows = db.account.find({"_id": {"$in": list(account_ids)}, "role": "CUSTOMER"}, {"_id": 1})
    return {int(r["_id"]) for r in rows}


def load_rfm(db: Database, now: datetime, account_ids: Sequence[int] | None = None) -> list[Rfm]:
    """R, F, M của mọi khách có đơn Đã giao, hoặc chỉ của `account_ids`; xếp theo mã tài khoản."""
    match: dict = {"status": "DELIVERED"}
    if account_ids is not None:
        match["accountId"] = {"$in": list(account_ids)}
    rows = list(
        db.orders.aggregate(
            [
                {"$match": match},
                {
                    "$group": {
                        "_id": "$accountId",
                        "lastOrderAt": {"$max": "$createdAt"},
                        "frequency": {"$sum": 1},
                        "monetary": {"$sum": "$totalAmount"},
                    }
                },
                {"$sort": {"_id": 1}},
            ]
        )
    )
    customers = customer_ids(db, (r["_id"] for r in rows))
    return [
        Rfm(
            account_id=int(r["_id"]),
            recency=recency_days(to_local(r["lastOrderAt"]), now),
            frequency=int(r["frequency"]),
            monetary=int(r["monetary"]),
        )
        for r in rows
        if r["_id"] in customers
    ]
