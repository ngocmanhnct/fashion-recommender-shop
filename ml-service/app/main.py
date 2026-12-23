"""Điểm vào của ml-service: khởi tạo ứng dụng FastAPI, kết nối MongoDB và tiến trình lấy việc."""

import logging
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from datetime import timedelta

from fastapi import FastAPI, Request
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.clock import local_now
from app.config import Settings
from app.db import connect
from app.recommendation import api as recommendation_api
from app.recommendation.cache import ModelCache
from app.recommendation.data import VIEW_WINDOW_DAYS
from app.recommendation.store import enqueue_all, make_handler
from app.recompute.queue import RECOMMENDATION, SEGMENT_ASSIGN, pending_counts
from app.recompute.worker import Handler, RecomputeWorker
from app.segmentation import store as segmentation_store

# uvicorn chỉ cấu hình log của chính nó; dòng này cho log của app (vd tiến trình lấy việc) hiện ra.
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def task_handlers(cache: ModelCache) -> dict[str, Handler]:
    """Hàm xử lý theo loại việc của recompute_request. Loại việc chưa có hàm xử lý thì yêu cầu
    nằm chờ trong CSDL, không mất."""
    return {
        RECOMMENDATION: make_handler(cache),
        SEGMENT_ASSIGN: segmentation_store.make_handler(local_now),
    }


def nightly_job(cache: ModelCache) -> Callable[[Database], None]:
    """Việc mỗi đêm và khi khởi động: huấn luyện lại phân nhóm nếu đã đủ 1 tuần (BR-23), chưa đủ
    thì gán lại nhóm theo R, F, M mới nhất; học lại mô hình xếp hạng gợi ý, dựng lại mô hình gợi
    ý, yêu cầu tính lại gợi ý cho mọi khách."""
    logger = logging.getLogger(__name__)

    def run(db: Database) -> None:
        try:
            segmentation_store.retrain_if_due(db, local_now())
        except Exception:
            logger.exception("Huấn luyện lại phân nhóm khách hàng bị lỗi")
        try:
            cache.train_ranker(db, local_now())
        except Exception:
            logger.exception("Học lại mô hình xếp hạng gợi ý bị lỗi, giữ mô hình cũ")
        cache.invalidate()
        count = enqueue_all(db, local_now() - timedelta(days=VIEW_WINDOW_DAYS))
        logger.info("Đã yêu cầu tính lại gợi ý cho %d khách", count)

    return run


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Tạo kết nối CSDL và chạy tiến trình lấy việc khi khởi động; dừng khi tắt.

    Không chạm CSDL ở đây: MongoDB chưa sẵn sàng thì tiến trình lấy việc tự thử lại.
    """
    settings = Settings.from_env()
    db = connect(settings)
    # Mô hình gợi ý trong bộ nhớ, dùng chung cho tiến trình lấy việc và API gợi ý tính ngay.
    cache = ModelCache()
    worker = RecomputeWorker(
        db,
        task_handlers(cache),
        poll_interval_seconds=settings.poll_interval_seconds,
        batch_size=settings.batch_size,
        maintenance=nightly_job(cache),
    )
    app.state.db = db
    app.state.model_cache = cache
    app.state.worker = worker
    if settings.worker_enabled:
        worker.start()
    try:
        yield
    finally:
        worker.stop()
        db.client.close()


app = FastAPI(title="Fashion Shop ML Service", lifespan=lifespan)
app.include_router(recommendation_api.router)


@app.get("/health")
def health() -> dict[str, str]:
    """Trả về trạng thái service — cùng định dạng với /actuator/health của backend.

    Cố ý không kiểm tra CSDL: MongoDB gián đoạn thì tiến trình lấy việc tự thử lại, không cần
    Docker khởi động lại ml-service.
    """
    return {"status": "UP"}


@app.get("/recompute/status")
def recompute_status(request: Request) -> dict[str, object]:
    """Trạng thái tiến trình lấy việc và số yêu cầu đang chờ theo loại việc (để kiểm tra)."""
    status = request.app.state.worker.status()
    try:
        status["pending"] = pending_counts(request.app.state.db)
    except PyMongoError as exc:
        status["pending"] = None
        status["pendingError"] = f"{type(exc).__name__}: {exc}".splitlines()[0]
    return status
