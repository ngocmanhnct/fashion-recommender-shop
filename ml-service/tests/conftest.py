"""Fixture dùng chung: MongoDB riêng cho test của ml-service.

Mặc định mỗi lần chạy pytest tự bật 1 tiến trình `mongod` tạm (replica set 1 node, thư mục dữ liệu
tạm, cổng trống) rồi tắt khi xong, nên không đụng CSDL dev và nhiều lần chạy song song không đụng
nhau. Tìm `mongod` trong PATH, rồi trong bản mà test của `api/` đã tải (`npm test` trong api/). Đặt
ML_TEST_MONGODB_URI để dùng máy chủ có sẵn (vd service container của CI). Không có cái nào thì các
test cần CSDL được bỏ qua; ML_TEST_REQUIRE_DB=1 thì báo lỗi thay vì bỏ qua.
"""

import os
import shutil
import socket
import subprocess
import tempfile
import time
import uuid
from collections.abc import Iterator
from pathlib import Path

import pytest
from pymongo import MongoClient
from pymongo.database import Database

API_DIR = Path(__file__).resolve().parents[2] / "api"
BINARY_DIRS = (
    API_DIR / "node_modules/.cache/mongodb-memory-server",
    Path.home() / ".cache/mongodb-binaries",
)

# Các ràng buộc duy nhất của backend (api/src/modules/*/*.model.ts) mà ml-service có thể vi phạm.
UNIQUE_INDEXES = {
    "account": ["email"],
    "orders": ["idempotencyKey"],
    "review": ["accountId", "productId"],
    "cart_item": ["accountId", "variantId"],
    "wishlist_item": ["accountId", "productId"],
    "customer_segment": ["code"],
    "recompute_request": ["accountId", "taskType"],
}


def _find_mongod() -> str | None:
    """Đường dẫn chương trình mongod, None nếu máy không có."""
    found = shutil.which("mongod")
    if found:
        return found
    for folder in BINARY_DIRS:
        for file in sorted(folder.glob("mongod*"), reverse=True):
            if not file.name.endswith(".md5"):
                return str(file)
    return None


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _start_replica_set(port: int) -> None:
    """Chờ mongod nhận kết nối, khởi tạo replica set và chờ nó thành PRIMARY."""
    client: MongoClient = MongoClient(
        "127.0.0.1", port, directConnection=True, serverSelectionTimeoutMS=30_000
    )
    try:
        member = {"_id": 0, "host": f"127.0.0.1:{port}"}
        client.admin.command("replSetInitiate", {"_id": "rs0", "members": [member]})
        deadline = time.monotonic() + 30
        while not client.admin.command("hello")["isWritablePrimary"]:
            if time.monotonic() > deadline:
                raise TimeoutError("mongod không thành PRIMARY sau 30 giây")
            time.sleep(0.05)
    finally:
        client.close()


@pytest.fixture(scope="session")
def mongo_uri() -> Iterator[str]:
    """URI (kèm tên CSDL riêng của lần chạy này) tới MongoDB cho test."""
    name = f"mltest_{uuid.uuid4().hex[:8]}"
    external = os.environ.get("ML_TEST_MONGODB_URI")
    if external:
        client: MongoClient = MongoClient(external, serverSelectionTimeoutMS=10_000)
        base, _, query = external.partition("?")
        scheme, _, rest = base.partition("://")
        host = rest.split("/")[0]
        yield f"{scheme}://{host}/{name}" + (f"?{query}" if query else "")
        client.drop_database(name)
        client.close()
        return
    mongod = _find_mongod()
    if mongod is None:
        message = "không có mongod và không đặt ML_TEST_MONGODB_URI"
        if os.environ.get("ML_TEST_REQUIRE_DB") == "1":
            pytest.fail(f"Test cần MongoDB: {message}")
        pytest.skip(f"Bỏ qua test cần MongoDB: {message}")
    port = _free_port()
    with tempfile.TemporaryDirectory(prefix="mltest-", ignore_cleanup_errors=True) as data:
        process = subprocess.Popen(
            [mongod, "--port", str(port), "--dbpath", data, "--replSet", "rs0"]
            + ["--bind_ip", "127.0.0.1", "--quiet"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            _start_replica_set(port)
            yield f"mongodb://127.0.0.1:{port}/{name}?replicaSet=rs0"
        finally:
            process.terminate()
            process.wait(timeout=30)


@pytest.fixture(scope="session")
def _session_db(mongo_uri: str) -> Iterator[Database]:
    """Kết nối dùng chung cả lần chạy, CSDL có sẵn các ràng buộc duy nhất của backend."""
    client: MongoClient = MongoClient(mongo_uri, serverSelectionTimeoutMS=10_000)
    database = client.get_default_database()
    for collection, fields in UNIQUE_INDEXES.items():
        database[collection].create_index([(f, 1) for f in fields], unique=True)
    yield database
    client.close()


@pytest.fixture
def db(_session_db: Database) -> Database:
    """CSDL test, trống ở đầu mỗi test."""
    for name in _session_db.list_collection_names():
        _session_db[name].delete_many({})
    return _session_db


@pytest.fixture
def broken_db() -> Iterator[Database]:
    """CSDL không kết nối được (cổng 1 luôn từ chối)."""
    client: MongoClient = MongoClient("mongodb://127.0.0.1:1/x", serverSelectionTimeoutMS=100)
    yield client.get_default_database()
    client.close()
