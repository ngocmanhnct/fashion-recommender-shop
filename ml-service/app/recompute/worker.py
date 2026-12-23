"""Tiến trình lấy việc: mỗi 2 giây đọc các yêu cầu đến hạn trong `recompute_request` và xử lý.

Quy tắc:
- Chỉ 1 tiến trình lấy việc cho mỗi CSDL, giữ khóa có hạn trong collection `worker_lock` (MongoDB
  không có khóa kiểu GET_LOCK). Luồng riêng gia hạn khóa mỗi LEASE_SECONDS / 3 giây, kể cả lúc đang
  tính lâu; tiến trình chết đột ngột thì khóa tự hết hạn sau LEASE_SECONDS. Chạy thử ml-service
  trên máy trong khi Docker cũng chạy (cùng MongoDB) thì bản sau chỉ đứng chờ.
- Hàm xử lý đọc dữ liệu, tính, rồi ghi kết quả trong 1 giao dịch của riêng nó. Sau đó mới xóa yêu
  cầu, chỉ khi `version` chưa đổi: có yêu cầu mới trong lúc tính thì lượt sau tính lại. Chết giữa 2
  bước thì yêu cầu còn đó và được tính lại (kết quả ghi đè nên tính lại không sao).
- Xử lý lỗi thì giữ yêu cầu và lùi hạn thử lại.
- MongoDB chưa chạy thì ghi log và thử lại ở lượt sau, không làm sập ml-service. `/health` không
  chạm CSDL nên Docker vẫn thấy ml-service chạy.
"""

import logging
import threading
import time
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta
from datetime import time as day_time

from pymongo import ReturnDocument
from pymongo.database import Database
from pymongo.errors import ConnectionFailure, PyMongoError

from app.clock import VIETNAM, utc_now
from app.recompute.queue import (
    RecomputeRequest,
    delete_if_unchanged,
    fetch_due,
    record_failure,
)

logger = logging.getLogger(__name__)

LOCK_NAME = "recompute_worker"
LEASE_SECONDS = 30.0

Handler = Callable[[Database, RecomputeRequest], None]
"""Hàm xử lý 1 loại việc: tính và ghi kết quả. Phải chạy lại được (ghi đè, không cộng dồn)."""

Maintenance = Callable[[Database], None]
"""Việc chạy khi bắt đầu lấy việc và mỗi đêm (vd yêu cầu tính lại gợi ý cho mọi khách)."""

NIGHTLY_AT = day_time(2, 0)
"""Giờ Việt Nam."""


def _describe_db_error(exc: PyMongoError) -> str:
    """Mô tả ngắn lỗi CSDL để ghi log."""
    if isinstance(exc, ConnectionFailure):
        return "Chưa kết nối được MongoDB"
    return f"{type(exc).__name__}: {exc}".splitlines()[0]


class RecomputeWorker:
    """Vòng lấy việc chạy trong 1 luồng nền của ml-service."""

    def __init__(
        self,
        db: Database,
        handlers: dict[str, Handler],
        poll_interval_seconds: float = 2.0,
        batch_size: int = 50,
        lock_retry_seconds: float = 10.0,
        lease_seconds: float = LEASE_SECONDS,
        error_log_interval_seconds: float = 60.0,
        maintenance: Maintenance | None = None,
        clock: Callable[[], datetime] = lambda: datetime.now(VIETNAM),
    ) -> None:
        """Nhận CSDL, các hàm xử lý theo loại việc, nhịp lấy việc và việc chạy mỗi đêm."""
        self.db = db
        self.owner = uuid.uuid4().hex
        self.handlers = dict(handlers)
        self.poll_interval_seconds = poll_interval_seconds
        self.batch_size = batch_size
        self.lock_retry_seconds = lock_retry_seconds
        self.lease_seconds = lease_seconds
        self.error_log_interval_seconds = error_log_interval_seconds
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._heartbeat: threading.Thread | None = None
        self._holds_lock = False
        self._next_lock_attempt = 0.0
        self._last_error_logged: tuple[str, float] | None = None
        self.last_poll_at: datetime | None = None
        self.last_error: str | None = None
        self.processed = 0
        self.failed = 0
        self.maintenance = maintenance
        self.clock = clock
        self.last_maintenance_at: datetime | None = None

    # ---- vòng đời ----

    def start(self) -> None:
        """Chạy vòng lấy việc trong luồng nền (daemon, tự dừng khi tiến trình thoát)."""
        if self._thread is not None:
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="recompute-worker", daemon=True)
        self._thread.start()
        self._heartbeat = threading.Thread(
            target=self._renew_lease, name="recompute-worker-lease", daemon=True
        )
        self._heartbeat.start()
        logger.info(
            "Bắt đầu lấy việc mỗi %.1f giây, loại việc: %s",
            self.poll_interval_seconds,
            ", ".join(sorted(self.handlers)) or "chưa có",
        )

    def stop(self, timeout: float = 10.0) -> None:
        """Dừng vòng lấy việc (sau việc đang làm dở) và nhả khóa."""
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout)
            self._thread = None
        if self._heartbeat is not None:
            self._heartbeat.join(timeout)
            self._heartbeat = None
        self._release_lock()

    def _run(self) -> None:
        """Thân luồng nền: lặp tick() đến khi có lệnh dừng.

        Lượt vừa lấy đủ `batch_size` yêu cầu thì có thể còn việc đến hạn (vd sau lần yêu cầu tính
        lại cho mọi khách lúc 02:00): lấy tiếp ngay, không chờ. Yêu cầu lỗi bị lùi hạn nên không
        lấy lại ngay, vòng lặp không quay liên tục."""
        while not self._stop.is_set():
            if self.tick() >= self.batch_size:
                continue
            self._stop.wait(self.poll_interval_seconds)

    def tick(self) -> int:
        """Một lượt: giữ khóa rồi xử lý các yêu cầu đến hạn. Trả về số yêu cầu đã lấy.

        Lỗi CSDL không lan ra ngoài: ghi lại ở `last_error`, lượt sau thử lại.
        """
        try:
            if not self._ensure_lock():
                return 0
            self.run_maintenance_if_due()
            count = self.poll_once()
            self.last_error = None
            return count
        except PyMongoError as exc:
            self._holds_lock = False
            self._report_error(_describe_db_error(exc))
            return 0

    # ---- khóa: chỉ 1 tiến trình lấy việc ----

    @property
    def holds_lock(self) -> bool:
        """True nếu tiến trình này đang giữ khóa lấy việc."""
        return self._holds_lock

    def _lease(self) -> bool:
        """Xin hoặc gia hạn khóa, bằng 1 lệnh và giờ của máy chủ MongoDB. Trả về True nếu đang giữ:
        khóa chưa ai giữ, của chính mình, hoặc của tiến trình khác nhưng đã hết hạn."""
        mine = {
            "$or": [
                {"$eq": [{"$ifNull": ["$owner", self.owner]}, self.owner]},
                {"$lte": ["$expiresAt", "$$NOW"]},
            ]
        }
        expires_at = {"$add": ["$$NOW", int(self.lease_seconds * 1000)]}
        doc = self.db.worker_lock.find_one_and_update(
            {"_id": LOCK_NAME},
            [
                {
                    "$set": {
                        "owner": {"$cond": [mine, self.owner, "$owner"]},
                        "expiresAt": {"$cond": [mine, expires_at, "$expiresAt"]},
                    }
                }
            ],
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return doc["owner"] == self.owner

    def _ensure_lock(self) -> bool:
        """Giữ khóa lấy việc của CSDL; gia hạn mỗi lượt."""
        if not self._holds_lock and time.monotonic() < self._next_lock_attempt:
            return False
        held = self._lease()
        if held:
            if not self._holds_lock:
                logger.info("Đã giữ khóa lấy việc của CSDL '%s'", self.db.name)
        else:
            if self._holds_lock:
                logger.warning("Mất khóa lấy việc, sẽ xin lại")
            self._next_lock_attempt = time.monotonic() + self.lock_retry_seconds
            self._report_error("Một tiến trình ml-service khác đang lấy việc trên CSDL này, chờ")
        self._holds_lock = held
        return held

    def _renew_lease(self) -> None:
        """Luồng gia hạn khóa: 1 việc tính lâu hơn hạn của khóa cũng không làm mất khóa."""
        while not self._stop.wait(self.lease_seconds / 3):
            if not self._holds_lock:
                continue
            try:
                self._holds_lock = self._lease()
            except PyMongoError as exc:
                logger.warning("Chưa gia hạn được khóa lấy việc: %s", _describe_db_error(exc))

    def _release_lock(self) -> None:
        """Nhả khóa để tiến trình khác lấy được ngay, không phải chờ hết hạn."""
        if not self._holds_lock:
            return
        self._holds_lock = False
        try:
            self.db.worker_lock.delete_one({"_id": LOCK_NAME, "owner": self.owner})
        except PyMongoError:
            pass  # không nhả được thì khóa tự hết hạn

    # ---- việc mỗi đêm ----

    def maintenance_due(self, now: datetime) -> bool:
        """Đến lượt chạy: chưa chạy lần nào từ lúc khởi động, hoặc đã qua mốc 02:00 gần nhất."""
        if self.maintenance is None:
            return False
        if self.last_maintenance_at is None:
            return True
        latest = datetime.combine(now.date(), NIGHTLY_AT, tzinfo=now.tzinfo)
        if now < latest:
            latest -= timedelta(days=1)
        return self.last_maintenance_at < latest

    def run_maintenance_if_due(self) -> bool:
        """Chạy việc mỗi đêm nếu đến lượt. Trả về True nếu đã chạy.

        Lỗi CSDL thì để lượt sau thử lại; lỗi khác thì ghi log và chờ đến đêm sau, để không lặp
        lỗi mỗi 2 giây.
        """
        now = self.clock()
        if not self.maintenance_due(now):
            return False
        try:
            self.maintenance(self.db)
        except PyMongoError:
            raise
        except Exception:
            logger.exception("Lỗi khi chạy việc định kỳ, chờ lượt sau")
            self.last_maintenance_at = now
            return False
        self.last_maintenance_at = now
        logger.info("Đã chạy việc định kỳ lúc %s", now.isoformat(timespec="seconds"))
        return True

    # ---- lấy việc ----

    def poll_once(self) -> int:
        """Đọc các yêu cầu đến hạn rồi xử lý lần lượt. Trả về số yêu cầu."""
        requests = fetch_due(self.db, sorted(self.handlers), self.batch_size)
        self.last_poll_at = utc_now()
        for request in requests:
            if self._stop.is_set():
                break
            self._process(request)
        return len(requests)

    def _process(self, request: RecomputeRequest) -> None:
        """Xử lý 1 yêu cầu; lỗi của hàm xử lý thì ghi vào yêu cầu để thử lại sau."""
        handler = self.handlers[request.task_type]
        started = time.perf_counter()
        try:
            handler(self.db, request)
            deleted = delete_if_unchanged(self.db, request)
        except Exception as exc:  # noqa: BLE001 - lỗi nào của hàm xử lý cũng phải ghi để thử lại
            self.failed += 1
            delay = record_failure(self.db, request, f"{type(exc).__name__}: {exc}")
            logger.warning(
                "Lỗi khi tính %s cho tài khoản %d (lần %d): %s. %s",
                request.task_type,
                request.account_id,
                request.attempts + 1,
                exc,
                f"Thử lại sau {delay} giây" if delay else "Đã có yêu cầu mới, giữ hạn của nó",
            )
            return
        self.processed += 1
        # Số đo cho mục 7.5 của báo cáo: thời gian từ lúc đến hạn tới lúc xong, và thời gian tính.
        waited_ms = max((utc_now() - request.due_at).total_seconds() * 1000, 0)
        logger.info(
            "Đã tính %s cho tài khoản %d: xong sau hạn %.0f ms, tính %.0f ms%s",
            request.task_type,
            request.account_id,
            waited_ms,
            (time.perf_counter() - started) * 1000,
            "" if deleted else "; có yêu cầu mới trong lúc tính, lượt sau tính lại",
        )

    # ---- trạng thái, log ----

    def _report_error(self, message: str) -> None:
        """Lưu lỗi gần nhất; cùng 1 lỗi chỉ ghi log mỗi phút 1 lần (vòng lặp chạy mỗi 2 giây)."""
        self.last_error = message
        now = time.monotonic()
        last = self._last_error_logged
        if last is None or last[0] != message or now - last[1] >= self.error_log_interval_seconds:
            logger.warning("%s", message)
            self._last_error_logged = (message, now)

    def status(self) -> dict[str, object]:
        """Trạng thái để xem nhanh qua `/recompute/status`."""
        return {
            "running": self._thread is not None and self._thread.is_alive(),
            "holdsLock": self.holds_lock,
            "taskTypes": sorted(self.handlers),
            "lastPollAt": self.last_poll_at.isoformat() + "Z" if self.last_poll_at else None,
            "processed": self.processed,
            "failed": self.failed,
            "lastError": self.last_error,
            "lastMaintenanceAt": (
                self.last_maintenance_at.isoformat(timespec="seconds")
                if self.last_maintenance_at
                else None
            ),
        }
