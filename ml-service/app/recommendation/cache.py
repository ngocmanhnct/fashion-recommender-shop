"""Giữ mô hình gợi ý trong bộ nhớ, dựng lại khi dữ liệu đổi.

- Dấu hiệu dữ liệu đổi (`data.signature`): sản phẩm hoặc đơn hàng có bản ghi mới, bị xóa hay được
  ghi lại. Khi đó dựng lại tồn kho, số đã bán, lượt bán theo thời gian (cho điểm "đang bán chạy",
  tính tại lúc gợi ý nên không cần dựng lại khi thời gian trôi), điểm đánh giá và ma trận "hay mua
  cùng" (vài chục mili giây).
- Vector sản phẩm (TF-IDF, mất khoảng nửa giây với 1.000 sản phẩm) chỉ dựng lại khi thông tin dùng
  để dựng vector thật sự khác (tên, mô tả, danh mục, thương hiệu, giá thấp nhất, thêm hay bớt sản
  phẩm): backend ghi số đã bán lên sản phẩm, nên đơn nào cũng làm `updatedAt` của sản phẩm đổi.
- Mô hình xếp hạng (ranker.py) học lại khi gọi `train_ranker` (mỗi đêm và lúc khởi động, trong
  tiến trình lấy việc), không học lại sau mỗi đơn: học mất vài giây, còn API phải trả lời ngay.
Kiểm tra dấu hiệu thay đổi tối đa mỗi CHECK_INTERVAL_SECONDS giây. Tiến trình lấy việc và các
request API dùng chung 1 bộ đệm, nên việc dựng lại được khóa; mô hình đã dựng không bao giờ sửa,
chỉ thay bằng bản mới.
"""

import logging
import threading
import time
from datetime import datetime

from pymongo.database import Database

from app.clock import local_now
from app.recommendation import data, ranker
from app.recommendation.copurchase import build_copurchase
from app.recommendation.features import CatalogItem, ItemVectors
from app.recommendation.model import Recommender
from app.recommendation.ranker import Ranker
from app.recommendation.trending import SalesHistory

logger = logging.getLogger(__name__)

CHECK_INTERVAL_SECONDS = 5.0


class ModelCache:
    """Bộ đệm mô hình gợi ý dùng chung trong 1 tiến trình ml-service."""

    def __init__(self, check_interval_seconds: float = CHECK_INTERVAL_SECONDS) -> None:
        """Bộ đệm rỗng; mô hình dựng ở lần gọi `get` đầu tiên."""
        self.check_interval_seconds = check_interval_seconds
        self._lock = threading.Lock()
        self._model: Recommender | None = None
        self._items: list[CatalogItem] = []
        self._vectors: ItemVectors | None = None
        self._signature: tuple | None = None
        self._checked_at = float("-inf")
        self._ranker: Ranker | None = None
        self.built_at: float | None = None

    def get(self, db: Database) -> Recommender | None:
        """Mô hình hiện tại, dựng lại trước nếu dữ liệu đã đổi; None nếu chưa có sản phẩm nào."""
        with self._lock:
            now = time.monotonic()
            if now - self._checked_at < self.check_interval_seconds:
                return self._model
            self._refresh(db)
            self._checked_at = now
            return self._model

    def train_ranker(self, db: Database, now: datetime) -> Ranker | None:
        """Học lại mô hình xếp hạng từ lịch sử đơn đến `now` (giờ Việt Nam);
        chưa đủ dữ liệu thì bỏ mô hình cũ, gợi ý theo hành vi dùng công thức hybrid."""
        with self._lock:
            self._refresh(db)
            vectors, items = self._vectors, self._items
        if vectors is None:
            return None
        started = time.perf_counter()
        learned = ranker.train(vectors, items, data.load_orders(db), data.load_ages(db, now), now)
        with self._lock:
            self._ranker = learned
            self._signature = None  # lần `get` sau dựng lại mô hình kèm bộ xếp hạng mới
            self._checked_at = float("-inf")
        if learned is None:
            logger.info("Chưa đủ dữ liệu để học mô hình xếp hạng, gợi ý dùng công thức hybrid")
        else:
            logger.info(
                "Đã học mô hình xếp hạng: %d tuần, %d khách, %d lượt mua trúng ứng viên (%.0f ms)",
                learned.summary.weeks,
                learned.summary.cases,
                learned.summary.positives,
                (time.perf_counter() - started) * 1000,
            )
        return learned

    def invalidate(self) -> None:
        """Bắt lần `get` sau dựng lại toàn bộ (vd mỗi đêm)."""
        with self._lock:
            self._signature = None
            self._vectors = None
            self._checked_at = float("-inf")

    def _refresh(self, db: Database) -> None:
        """Dựng lại phần đã đổi."""
        signature = data.signature(db)
        if signature == self._signature:
            return
        started = time.perf_counter()
        items = data.load_catalog(db)
        if not items:
            self._model, self._vectors, self._items = None, None, []
            self._signature = signature
            return
        rebuilt_vectors = self._vectors is None or items != self._items
        if rebuilt_vectors:
            self._vectors = ItemVectors(items)
            self._items = items
        orders = data.load_orders(db)
        copurchase = build_copurchase(
            data.purchase_pairs(orders), self._vectors.index, len(self._items)
        )
        bands = ranker.age_bands(data.load_ages(db, local_now()))
        sales = SalesHistory(data.sales_of(orders), self._vectors.index, len(self._items), bands)
        self._model = Recommender(
            self._vectors,
            self._items,
            data.load_stats(db),
            copurchase,
            data.load_brand_names(db),
            sales=sales,
            ranker=self._ranker,
        )
        self._signature = signature
        self.built_at = time.time()
        logger.info(
            "Đã dựng mô hình gợi ý (%d sản phẩm%s%s) trong %.0f ms",
            len(self._items),
            ", dựng lại vector" if rebuilt_vectors else "",
            ", có mô hình xếp hạng" if self._ranker is not None else "",
            (time.perf_counter() - started) * 1000,
        )
