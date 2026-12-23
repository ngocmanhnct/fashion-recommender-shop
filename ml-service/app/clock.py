"""Giờ dùng trong ml-service.

MongoDB lưu thời điểm UTC (`Date`), pymongo trả về datetime UTC không kèm múi giờ. Mô hình tính
theo giờ Việt Nam không kèm múi giờ (tuổi, "bạn vừa xem", ngày trong dữ liệu mô phỏng), nên đổi ở
đúng 2 chỗ: `to_local` ngay khi đọc và `to_utc` ngay trước khi ghi. Múi +7 cố định (Việt Nam không
đổi giờ theo mùa), không phụ thuộc múi giờ của máy.
"""

from datetime import UTC, datetime, timedelta, timezone

VIETNAM_OFFSET = timedelta(hours=7)
VIETNAM = timezone(VIETNAM_OFFSET)


def utc_now() -> datetime:
    """Giờ UTC hiện tại, không kèm múi giờ, như pymongo trả về."""
    return datetime.now(UTC).replace(tzinfo=None)


def local_now() -> datetime:
    """Giờ Việt Nam hiện tại, không kèm múi giờ."""
    return datetime.now(VIETNAM).replace(tzinfo=None)


def to_local(value: datetime) -> datetime:
    """Đổi thời điểm đọc từ MongoDB (UTC) sang giờ Việt Nam."""
    return value + VIETNAM_OFFSET


def to_utc(value: datetime) -> datetime:
    """Đổi giờ Việt Nam sang UTC để ghi vào MongoDB."""
    return value - VIETNAM_OFFSET
