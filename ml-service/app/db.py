"""Kết nối MongoDB dùng chung cho ml-service (pymongo).

Lược đồ và chỉ mục do backend (`api/src/modules/*/*.model.ts`) quản lý; ml-service chỉ đọc, ghi
dữ liệu đúng tên trường ở đó, trừ collection `worker_lock` của riêng nó (recompute/worker.py).
"""

from collections.abc import Callable

from pymongo import MongoClient, ReturnDocument
from pymongo.client_session import ClientSession
from pymongo.database import Database

from app.config import Settings

DEFAULT_DB = "fashionshop"
SERVER_SELECTION_TIMEOUT_MS = 5000


def connect(settings: Settings) -> Database:
    """CSDL ghi trong `MONGODB_URI`. Không chờ kết nối: MongoDB chưa chạy thì lệnh đầu tiên mới lỗi
    (sau tối đa 5 giây). Đóng bằng `db.client.close()`."""
    client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=SERVER_SELECTION_TIMEOUT_MS)
    return client.get_default_database(DEFAULT_DB)


def run_transaction[T](db: Database, work: Callable[[ClientSession], T]) -> T:
    """Chạy `work(session)` trong 1 giao dịch: lỗi thì không ghi gì.

    Xung đột ghi với giao dịch khác thì driver chạy lại cả `work`, nên `work` phải chạy lại được.
    MongoDB hủy giao dịch mở quá 60 giây: chỉ để các lệnh ghi (và đọc cần cho việc ghi) trong
    `work`, tính toán xong rồi mới mở giao dịch.
    """
    with db.client.start_session() as session:
        return session.with_transaction(work)


def next_id(db: Database, name: str, count: int = 1) -> int:
    """Lấy `count` mã số nguyên liên tiếp của collection `name`, trả về mã đầu tiên.

    Dùng chung bộ đếm `counters` với backend (`core/db/counters.ts`) và cũng chạy ngoài giao dịch,
    để không xung đột ghi với đơn hàng, tài khoản đang tạo cùng lúc.
    """
    doc = db.counters.find_one_and_update(
        {"_id": name},
        {"$inc": {"seq": count}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return int(doc["seq"]) - count + 1
