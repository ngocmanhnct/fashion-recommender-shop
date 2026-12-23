"""Các lệnh trên collection `recompute_request` (backend: `modules/recompute`).

Mỗi (tài khoản, loại việc) 1 bản ghi, `_id` là "<mã tài khoản>:<loại việc>". Mọi thời điểm là UTC.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta

from pymongo import ASCENDING, UpdateOne
from pymongo.client_session import ClientSession
from pymongo.database import Database

from app.clock import utc_now

RECOMMENDATION = "RECOMMENDATION"
SEGMENT_ASSIGN = "SEGMENT_ASSIGN"

MIN_RETRY_SECONDS = 10
MAX_RETRY_SECONDS = 600
MAX_ERROR_LENGTH = 1000


@dataclass(frozen=True)
class RecomputeRequest:
    """Một yêu cầu "tính lại việc `task_type` cho tài khoản `account_id`" đã đến hạn."""

    account_id: int
    task_type: str
    version: int
    attempts: int
    due_at: datetime

    @property
    def id(self) -> str:
        """`_id` của bản ghi trong collection."""
        return request_id(self.account_id, self.task_type)


def request_id(account_id: int, task_type: str) -> str:
    """`_id` của yêu cầu, cùng cách ghép với backend."""
    return f"{account_id}:{task_type}"


def enqueue(
    db: Database,
    requests: Iterable[tuple[int, str]],
    due_at: datetime | None = None,
    session: ClientSession | None = None,
) -> int:
    """Ghi yêu cầu cho các cặp (tài khoản, loại việc), mặc định đến hạn ngay; trả về số yêu cầu.

    Gộp như backend (`recompute.service.ts`): đã có yêu cầu thì giữ hạn sớm hơn và tăng `version`.
    """
    now = utc_now()
    due = due_at or now
    operations = [
        UpdateOne(
            {"_id": request_id(account_id, task_type)},
            [
                {
                    "$set": {
                        "accountId": account_id,
                        "taskType": task_type,
                        "dueAt": {"$min": [{"$ifNull": ["$dueAt", due]}, due]},
                        "version": {"$add": [{"$ifNull": ["$version", 0]}, 1]},
                        "attempts": {"$ifNull": ["$attempts", 0]},
                        "createdAt": {"$ifNull": ["$createdAt", now]},
                    }
                }
            ],
            upsert=True,
        )
        for account_id, task_type in requests
    ]
    if operations:
        db.recompute_request.bulk_write(operations, ordered=False, session=session)
    return len(operations)


def fetch_due(db: Database, task_types: list[str], limit: int) -> list[RecomputeRequest]:
    """Lấy tối đa `limit` yêu cầu đã đến hạn của các loại việc `task_types`, đến hạn sớm trước."""
    if not task_types:
        return []
    rows = (
        db.recompute_request.find({"dueAt": {"$lte": utc_now()}, "taskType": {"$in": task_types}})
        .sort([("dueAt", ASCENDING), ("accountId", ASCENDING)])
        .limit(limit)
    )
    return [
        RecomputeRequest(
            int(r["accountId"]),
            r["taskType"],
            int(r["version"]),
            int(r.get("attempts", 0)),
            r["dueAt"],
        )
        for r in rows
    ]


def delete_if_unchanged(db: Database, request: RecomputeRequest) -> bool:
    """Xóa yêu cầu vừa xử lý xong, chỉ khi không có yêu cầu mới đến trong lúc tính.

    Backend gộp yêu cầu mới vào cùng bản ghi và tăng `version`, nên `version` đổi nghĩa là phải
    tính lại: giữ bản ghi để lượt lấy việc sau xử lý tiếp. Trả về True nếu đã xóa.
    """
    result = db.recompute_request.delete_one({"_id": request.id, "version": request.version})
    return result.deleted_count == 1


def retry_delay_seconds(attempts: int) -> int:
    """Thời gian chờ trước lần thử lại thứ `attempts`: 10 giây, gấp đôi mỗi lần, tối đa 10 phút."""
    exponent = min(max(attempts - 1, 0), 10)
    return min(MIN_RETRY_SECONDS * 2**exponent, MAX_RETRY_SECONDS)


def record_failure(db: Database, request: RecomputeRequest, error: str) -> int | None:
    """Ghi lần tính lỗi: tăng `attempts`, lưu lỗi, lùi `dueAt`. Trả về số giây chờ.

    Không làm gì (trả về None) nếu trong lúc tính đã có yêu cầu mới: yêu cầu đó giữ hạn của nó.
    """
    delay = retry_delay_seconds(request.attempts + 1)
    result = db.recompute_request.update_one(
        {"_id": request.id, "version": request.version},
        {
            "$inc": {"attempts": 1},
            "$set": {
                "lastError": error[:MAX_ERROR_LENGTH],
                "dueAt": utc_now() + timedelta(seconds=delay),
            },
        },
    )
    return delay if result.matched_count == 1 else None


def pending_counts(db: Database) -> dict[str, dict[str, int]]:
    """Số yêu cầu đang chờ theo loại việc: tổng số và số đã đến hạn."""
    rows = db.recompute_request.aggregate(
        [
            {
                "$group": {
                    "_id": "$taskType",
                    "total": {"$sum": 1},
                    "due": {"$sum": {"$cond": [{"$lte": ["$dueAt", utc_now()]}, 1, 0]}},
                }
            }
        ]
    )
    return {r["_id"]: {"total": int(r["total"]), "due": int(r["due"])} for r in rows}
