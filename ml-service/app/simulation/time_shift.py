"""Tua thời gian để demo: `uv run python -m app.simulation.time_shift --days 1` (trong ml-service/).

Lùi mọi mốc thời gian trong CSDL (lượt xem, giỏ, đơn, khảo sát, lần huấn luyện phân nhóm, mã giảm
giá...) đi N ngày, trong 1 giao dịch. Với backend và ml-service, việc này giống hệt N ngày đã trôi
qua: lượt xem cũ đi N ngày, khảo sát cũ đi N ngày, mô hình phân nhóm huấn luyện cách đây thêm N
ngày. Sau đó khởi động lại ml-service (`docker compose restart ml-service`): lúc khởi động nó chạy
việc định kỳ ban đêm (huấn luyện lại hoặc xếp lại nhóm, tính lại gợi ý của mọi khách), nên trang
web hiện đúng gợi ý và nhóm của "N ngày sau".

Không đổi:
- `flyway_schema_history`: lịch sử migration, không phải dữ liệu của shop.
- `recompute_request`: hàng đợi tính lại, giờ UTC tính theo đồng hồ thật của máy; việc đang chờ
  vẫn chạy đúng hẹn.
- `account.birthdate`: ngày sinh khách tự nhập, lùi đi thì trang hồ sơ hiện sai ngày sinh.
- Cột sinh tự động (GENERATED): MySQL tự tính lại.

Tua ngược (số ngày âm) đưa dữ liệu về như cũ nếu chưa có hoạt động mới; có hoạt động mới thì hoạt
động đó sẽ nằm ở tương lai. Muốn chắc chắn về như cũ thì sao lưu trước rồi khôi phục bản sao lưu.
"""

import argparse
import sys
from dataclasses import dataclass

from sqlalchemy import Connection, Engine, bindparam, text
from sqlalchemy.exc import SQLAlchemyError

from app.config import Settings
from app.db import create_db_engine

MAX_DAYS = 365
DATE_TYPES = ("date", "datetime", "timestamp")
SKIP_TABLES = frozenset({"flyway_schema_history", "recompute_request"})
SKIP_COLUMNS = frozenset({("account", "birthdate")})


@dataclass(frozen=True)
class TableShift:
    """Các cột ngày giờ của 1 bảng sẽ được lùi, và số dòng có ít nhất 1 cột khác NULL."""

    table: str
    columns: tuple[str, ...]
    rows: int = 0


def date_columns(conn: Connection) -> list[TableShift]:
    """Bảng và cột ngày giờ của CSDL đang kết nối (theo information_schema), bỏ các cột không lùi."""
    result = conn.execute(
        text(
            """
            SELECT c.TABLE_NAME, c.COLUMN_NAME
            FROM information_schema.COLUMNS c
            JOIN information_schema.TABLES t
              ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
            WHERE c.TABLE_SCHEMA = DATABASE()
              AND t.TABLE_TYPE = 'BASE TABLE'
              AND c.DATA_TYPE IN :types
              AND c.EXTRA NOT LIKE '%GENERATED%'
            ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION
            """
        ).bindparams(bindparam("types", expanding=True)),
        {"types": list(DATE_TYPES)},
    )
    by_table: dict[str, list[str]] = {}
    for table, column in result:
        if table in SKIP_TABLES or (table, column) in SKIP_COLUMNS:
            continue
        by_table.setdefault(table, []).append(column)
    return [TableShift(table, tuple(columns)) for table, columns in by_table.items()]


def _quote(name: str) -> str:
    """Tên bảng/cột trong dấu `...` (tên lấy từ information_schema, không từ người dùng)."""
    return "`" + name.replace("`", "``") + "`"


def shift(conn: Connection, days: int, dry_run: bool = False) -> list[TableShift]:
    """Lùi mọi cột ngày giờ đi `days` ngày (âm thì tiến lên); trả số dòng đổi theo từng bảng.

    Mỗi bảng 1 câu UPDATE đổi mọi cột cùng lúc, nên các ràng buộc giữa 2 cột (vd hạn dùng mã sau
    ngày bắt đầu) luôn đúng. `dry_run` chỉ đếm, không ghi.
    """
    if days == 0 or abs(days) > MAX_DAYS:
        raise ValueError(f"Số ngày phải khác 0 và không quá {MAX_DAYS} (nhận {days}).")
    shifted = []
    for item in date_columns(conn):
        table = _quote(item.table)
        not_null = " OR ".join(f"{_quote(c)} IS NOT NULL" for c in item.columns)
        if dry_run:
            rows = conn.execute(text(f"SELECT COUNT(*) FROM {table} WHERE {not_null}")).scalar_one()
        else:
            sets = ", ".join(
                f"{_quote(c)} = {_quote(c)} - INTERVAL :days DAY" for c in item.columns
            )
            rows = conn.execute(
                text(f"UPDATE {table} SET {sets} WHERE {not_null}"), {"days": days}
            ).rowcount
        shifted.append(TableShift(item.table, item.columns, int(rows)))
    return shifted


def parse_args(argv: list[str] | None) -> argparse.Namespace:
    """Đọc tham số dòng lệnh."""
    parser = argparse.ArgumentParser(
        prog="python -m app.simulation.time_shift",
        description=(
            "Tua thời gian để demo: lùi mọi mốc thời gian trong CSDL đi N ngày, như thể N ngày đã "
            "trôi qua. Sau đó khởi động lại ml-service để tính lại gợi ý và phân nhóm."
        ),
    )
    parser.add_argument(
        "--days",
        type=int,
        required=True,
        help=f"số ngày tua tới (1 đến {MAX_DAYS}); số âm để tua ngược về",
    )
    parser.add_argument("--dry-run", action="store_true", help="chỉ in số dòng sẽ đổi, không ghi")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None, engine: Engine | None = None) -> int:
    """Điểm vào dòng lệnh. Mã thoát: 0 thành công, 1 lỗi CSDL, 2 tham số không hợp lệ."""
    args = parse_args(argv)
    settings = Settings.from_env()
    own_engine = engine is None
    engine = engine or create_db_engine(settings)
    print(f"CSDL: {settings.db_name} trên {settings.db_host}:{settings.db_port}")
    try:
        with engine.begin() as conn:
            shifted = shift(conn, args.days, args.dry_run)
    except ValueError as exc:
        print(f"Lỗi: {exc}", file=sys.stderr)
        return 2
    except SQLAlchemyError as exc:
        print(f"Lỗi CSDL (không ghi gì): {str(exc.orig or exc).splitlines()[0]}", file=sys.stderr)
        return 1
    finally:
        if own_engine:
            engine.dispose()
    verb = "Sẽ đổi" if args.dry_run else "Đã đổi"
    direction = "tới" if args.days > 0 else "ngược về"
    for item in shifted:
        if item.rows:
            print(f"  {item.table:28} {item.rows:6} dòng ({', '.join(item.columns)})")
    total = sum(item.rows for item in shifted)
    print(f"{verb} {total} dòng: tua {direction} {abs(args.days)} ngày.")
    if not args.dry_run:
        print("Bước tiếp: docker compose restart ml-service (tính lại gợi ý và phân nhóm).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
