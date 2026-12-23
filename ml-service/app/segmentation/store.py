"""Ghi, đọc mô hình phân nhóm trong CSDL; gán nhóm khi có đơn Đã giao và mỗi đêm; huấn luyện lại
hằng tuần.

Chỉ ml-service ghi các collection segment_model, customer_segment, account_segment, và chỉ từ tiến
trình lấy việc (hàm xử lý SEGMENT_ASSIGN và việc mỗi đêm) hoặc lệnh `evaluate --save`, nên không
có 2 nơi ghi đè lên nhau trong lúc chạy bình thường.
"""

import logging
from collections.abc import Callable
from datetime import datetime, timedelta

from pymongo import DESCENDING, ReplaceOne
from pymongo.client_session import ClientSession
from pymongo.database import Database

from app.clock import to_local, to_utc
from app.db import next_id, run_transaction
from app.recompute.queue import RecomputeRequest
from app.segmentation.model import Segment, SegmentModel, train
from app.segmentation.rfm import Rfm, load_rfm

logger = logging.getLogger(__name__)

RETRAIN_INTERVAL = timedelta(days=7)
"""BR-23: huấn luyện lại mỗi tuần. **[Giả định]** tần suất, đổi ở đây."""

RETRAIN_TOLERANCE = timedelta(hours=1)
"""Việc đêm chạy lúc 02:00 nhưng có thể trễ vài phút: lần trước 02:03 thì 7 ngày sau 02:00 vẫn
coi như đã đủ 1 tuần."""


def save_model(db: Database, model: SegmentModel, rows: list[Rfm], now: datetime) -> int:
    """Ghi mô hình mới, thay toàn bộ nhóm và kết quả phân nhóm cũ trong 1 giao dịch (trang quản trị
    không bao giờ thấy nhóm mới mà khách còn ở nhóm cũ). Trả về mã bản ghi segment_model."""
    computed_at = to_utc(now.replace(microsecond=0))
    model_id = next_id(db, "segment_model")
    first_segment_id = next_id(db, "customer_segment", len(model.segments))
    training = {
        "_id": model_id,
        "clusterCount": len(model.segments),
        "elbowClusterCount": int(model.elbow_k),
        "customerCount": int(model.customer_count),
        "silhouette": float(model.silhouette),
        "logRecencyMean": float(model.mean[0]),
        "logRecencyStd": float(model.std[0]),
        "logFrequencyMean": float(model.mean[1]),
        "logFrequencyStd": float(model.std[1]),
        "logMonetaryMean": float(model.mean[2]),
        "logMonetaryStd": float(model.std[2]),
        "trainedAt": computed_at,
    }
    segments = [
        {
            "_id": first_segment_id + i,
            "modelId": model_id,
            "code": segment.code,
            "name": segment.name,
            "description": segment.description,
            "centerRecency": float(segment.center[0]),
            "centerFrequency": float(segment.center[1]),
            "centerMonetary": float(segment.center[2]),
            "computedAt": computed_at,
        }
        for i, segment in enumerate(model.segments)
    ]
    segment_ids = {segment["code"]: segment["_id"] for segment in segments}
    assignments = _assignments(rows, model.assign(rows), segment_ids, computed_at)

    def write(session: ClientSession) -> None:
        db.segment_model.insert_one(training, session=session)
        db.account_segment.delete_many({}, session=session)
        db.customer_segment.delete_many({}, session=session)
        db.customer_segment.insert_many(segments, session=session)
        if assignments:
            db.account_segment.insert_many(assignments, session=session)

    run_transaction(db, write)
    return model_id


def _assignments(
    rows: list[Rfm], segments: list[Segment], segment_ids: dict[str, int], computed_at: datetime
) -> list[dict]:
    """Bản ghi account_segment của từng khách (`_id` là mã tài khoản)."""
    return [
        {
            "_id": row.account_id,
            "segmentId": segment_ids[segment.code],
            "rfmRecency": row.recency,
            "rfmFrequency": row.frequency,
            "rfmMonetary": row.monetary,
            "computedAt": computed_at,
        }
        for row, segment in zip(rows, segments, strict=True)
    ]


def _assign(
    db: Database,
    rows: list[Rfm],
    current: tuple[SegmentModel, dict[str, int], datetime],
    now: datetime,
) -> None:
    """Xếp các khách `rows` vào nhóm gần nhất của mô hình `current`, ghi đè nhóm cũ của họ."""
    if not rows:
        return
    model, segment_ids, _ = current
    documents = _assignments(
        rows, model.assign(rows), segment_ids, to_utc(now.replace(microsecond=0))
    )
    db.account_segment.bulk_write(
        [ReplaceOne({"_id": d["_id"]}, d, upsert=True) for d in documents], ordered=False
    )


def load_model(db: Database) -> tuple[SegmentModel, dict[str, int], datetime] | None:
    """Mô hình đang dùng, mã từng nhóm theo `code` và thời điểm huấn luyện (giờ Việt Nam); None nếu
    chưa huấn luyện lần nào."""
    training = db.segment_model.find_one({}, sort=[("_id", DESCENDING)])
    if training is None:
        return None
    rows = list(db.customer_segment.find({"modelId": training["_id"]}).sort("_id", 1))
    if not rows:
        return None
    model = SegmentModel(
        mean=(
            training["logRecencyMean"],
            training["logFrequencyMean"],
            training["logMonetaryMean"],
        ),
        std=(training["logRecencyStd"], training["logFrequencyStd"], training["logMonetaryStd"]),
        segments=tuple(
            Segment(
                code=r["code"],
                name=r["name"],
                description=r["description"],
                center=(r["centerRecency"], r["centerFrequency"], r["centerMonetary"]),
                size=0,
                mean_recency=0.0,
                mean_frequency=0.0,
                mean_monetary=0.0,
            )
            for r in rows
        ),
        silhouette=training["silhouette"],
        elbow_k=int(training["elbowClusterCount"]),
        customer_count=int(training["customerCount"]),
    )
    return model, {r["code"]: int(r["_id"]) for r in rows}, to_local(training["trainedAt"])


def retrain(db: Database, now: datetime) -> SegmentModel | None:
    """Huấn luyện trên mọi khách có đơn Đã giao và ghi kết quả; None (không ghi gì) nếu chưa
    đủ dữ liệu, giữ nguyên mô hình cũ nếu có."""
    rows = load_rfm(db, now)
    model = train(rows)
    if model is None:
        logger.info("Chưa đủ dữ liệu để phân nhóm: %d khách có đơn Đã giao", len(rows))
        return None
    save_model(db, model, rows, now)
    logger.info(
        "Đã phân nhóm %d khách thành %d nhóm (Silhouette %.3f, điểm gãy K = %d)",
        len(rows),
        len(model.segments),
        model.silhouette,
        model.elbow_k,
    )
    return model


def retrain_if_due(db: Database, now: datetime) -> bool:
    """Việc mỗi đêm: huấn luyện lại nếu chưa có mô hình hoặc mô hình đã gần 1 tuần tuổi; chưa
    đến hạn thì gán lại nhóm cho mọi khách theo R, F, M mới nhất (`reassign_all`)."""
    current = load_model(db)
    if current is not None and now - current[2] < RETRAIN_INTERVAL - RETRAIN_TOLERANCE:
        reassign_all(db, now, current)
        return False
    return retrain(db, now) is not None


def reassign_all(
    db: Database,
    now: datetime,
    current: tuple[SegmentModel, dict[str, int], datetime] | None = None,
) -> int:
    """Gán lại mọi khách vào nhóm gần nhất của mô hình hiện tại, không huấn luyện lại.

    R tăng mỗi ngày dù khách không làm gì, nên nếu chỉ gán khi có đơn Đã giao thì khách VIP
    lâu không mua vẫn nằm ở nhóm cũ tới lần huấn luyện sau. Trả về số khách đã gán."""
    if current is None:
        current = load_model(db)
        if current is None:
            return 0
    rows = load_rfm(db, now)
    _assign(db, rows, current, now)
    logger.info("Đã gán lại nhóm cho %d khách theo R, F, M mới nhất", len(rows))
    return len(rows)


def assign_account(db: Database, account_id: int, now: datetime) -> None:
    """Gán nhóm cho 1 khách theo mô hình hiện tại (BR-23), không huấn luyện lại. Chưa có mô hình
    thì huấn luyện lần đầu (đã gồm khách này). Khách không có đơn Đã giao thì xóa bản ghi (BR-24)."""
    rows = load_rfm(db, now, [account_id])
    if not rows:
        db.account_segment.delete_one({"_id": account_id})
        return
    current = load_model(db)
    if current is None:
        retrain(db, now)
        return
    _assign(db, rows, current, now)


def make_handler(clock: Callable[[], datetime]) -> Callable[[Database, RecomputeRequest], None]:
    """Hàm xử lý yêu cầu SEGMENT_ASSIGN cho tiến trình lấy việc."""

    def handle(db: Database, request: RecomputeRequest) -> None:
        assign_account(db, request.account_id, clock())

    return handle
