"""Ghi danh sách gợi ý trang chủ vào collection `recommendation` và yêu cầu tính lại hàng loạt.

Chỉ ml-service ghi `recommendation` (BR-20), và chỉ qua hàm xử lý yêu cầu RECOMMENDATION của tiến
trình lấy việc, nên không có 2 nơi ghi đè lên nhau.
"""

from collections.abc import Callable, Sequence
from datetime import datetime

from pymongo.client_session import ClientSession
from pymongo.database import Database

from app.clock import local_now, to_utc
from app.db import run_transaction
from app.recommendation.cache import ModelCache
from app.recommendation.data import load_signals
from app.recommendation.model import Suggestion
from app.recompute.queue import RECOMMENDATION, RecomputeRequest, enqueue

MAX_REASON_LENGTH = 255


def replace_recommendations(
    db: Database, account_id: int, suggestions: Sequence[Suggestion], generated_at: datetime
) -> None:
    """Thay danh sách cũ của tài khoản bằng danh sách mới trong 1 giao dịch (trang chủ không bao giờ
    đọc trúng lúc danh sách đang trống). `generated_at` là giờ Việt Nam."""
    rows = [
        {
            "_id": f"{account_id}:{rank}",
            "accountId": account_id,
            "productId": int(s.product_id),
            "rankPosition": rank,
            "score": float(s.score),
            "reason": s.reason[:MAX_REASON_LENGTH],
            "generatedAt": to_utc(generated_at),
        }
        for rank, s in enumerate(suggestions, start=1)
    ]

    def write(session: ClientSession) -> None:
        db.recommendation.delete_many({"accountId": account_id}, session=session)
        if rows:
            db.recommendation.insert_many(rows, session=session)

    run_transaction(db, write)


def make_handler(
    cache: ModelCache, clock: Callable[[], datetime] = local_now
) -> Callable[[Database, RecomputeRequest], None]:
    """Hàm xử lý yêu cầu RECOMMENDATION cho tiến trình lấy việc."""

    def handle(db: Database, request: RecomputeRequest) -> None:
        now = clock()
        model = cache.get(db)
        signals = load_signals(db, request.account_id, now)
        suggestions = [] if model is None or signals is None else model.for_account(signals)
        replace_recommendations(db, request.account_id, suggestions, now.replace(microsecond=0))

    return handle


def enqueue_all(db: Database, since: datetime) -> int:
    """Yêu cầu tính lại gợi ý cho mọi khách có danh sách, có đơn Đã giao, có lượt xem từ `since`
    hoặc đã làm khảo sát (mỗi đêm và khi ml-service khởi động). Trả về số khách.

    Bắt được các thay đổi không gắn với hành động của khách: sản phẩm hết hàng hay bị xóa, lượt
    xem cũ trôi ra ngoài 30 ngày, đêm trước bị lỡ vì máy tắt.
    """
    candidates = {
        *db.recommendation.distinct("accountId"),
        *db.orders.distinct("accountId", {"status": "DELIVERED"}),
        *db.product_view_log.distinct("accountId", {"viewedAt": {"$gte": to_utc(since)}}),
        *db.survey_result.distinct("_id", {"status": "COMPLETED"}),
    }
    customers = db.account.find({"role": "CUSTOMER"}, {"_id": 1}).sort("_id", 1)
    ids = [int(a["_id"]) for a in customers if a["_id"] in candidates]
    return enqueue(db, [(account_id, RECOMMENDATION) for account_id in ids])
