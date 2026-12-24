from datetime import datetime

import pytest
from sqlalchemy import text

from app.simulation.time_shift import date_columns, main, shift
from tests.db_helpers import create_account, request_recompute

CREATED = datetime(2026, 12, 20, 9, 30)
BIRTHDATE = "2004-05-06"


@pytest.fixture
def shift_db(clean_db):
    """1 khách (có ngày sinh), 1 yêu cầu tính lại, 1 mã giảm giá; mọi bảng khác giữ dữ liệu nạp sẵn
    của migration. Test nào tua thì tự tua ngược lại, để các test khác thấy CSDL như cũ."""
    with clean_db.begin() as conn:
        account_id = create_account(conn, "tua@test.vn")
        conn.execute(
            text(
                "UPDATE account SET created_at = :at, updated_at = :at, birthdate = :birth "
                "WHERE id = :id"
            ),
            {"at": CREATED, "birth": BIRTHDATE, "id": account_id},
        )
        request_recompute(conn, account_id, "RECOMMENDATION")
        conn.execute(
            text(
                "INSERT INTO voucher (code, discount_type, discount_value, valid_from, valid_until,"
                " created_at) VALUES ('TUA', 'FIXED', 10000, :start, :end, :start)"
            ),
            {"start": CREATED, "end": datetime(2026, 12, 31, 23, 59)},
        )
    yield clean_db
    with clean_db.begin() as conn:
        conn.execute(text("DELETE FROM voucher WHERE code = 'TUA'"))


def snapshot(engine):
    with engine.connect() as conn:
        account = conn.execute(
            text(
                "SELECT created_at, updated_at, birthdate FROM account WHERE email = 'tua@test.vn'"
            )
        ).one()
        voucher = conn.execute(
            text("SELECT valid_from, valid_until, created_at FROM voucher WHERE code = 'TUA'")
        ).one()
        queue = conn.execute(text("SELECT due_at, created_at FROM recompute_request")).one()
    return account, voucher, queue


def test_date_columns_skip_queue_migrations_and_birthdate(shift_db):
    with shift_db.connect() as conn:
        columns = {item.table: item.columns for item in date_columns(conn)}
    assert columns["account"] == ("created_at", "updated_at")
    assert columns["voucher"] == ("valid_from", "valid_until", "created_at")
    assert "viewed_at" in columns["product_view_log"]
    assert "recompute_request" not in columns
    assert "flyway_schema_history" not in columns


def test_shift_moves_every_date_back_and_reverse_restores(shift_db):
    account, voucher, queue = snapshot(shift_db)

    with shift_db.begin() as conn:
        shifted = {item.table: item.rows for item in shift(conn, 7)}
    assert shifted["account"] == 1
    assert shifted["voucher"] == 1

    moved_account, moved_voucher, moved_queue = snapshot(shift_db)
    assert moved_account.created_at == datetime(2026, 12, 13, 9, 30)
    assert moved_account.updated_at == datetime(2026, 12, 13, 9, 30)
    assert str(moved_account.birthdate) == BIRTHDATE
    assert moved_voucher.valid_from == datetime(2026, 12, 13, 9, 30)
    assert moved_voucher.valid_until == datetime(2026, 12, 24, 23, 59)
    assert moved_queue == queue

    with shift_db.begin() as conn:
        shift(conn, -7)
    assert snapshot(shift_db) == (account, voucher, queue)


def test_dry_run_counts_without_writing(shift_db):
    before = snapshot(shift_db)
    with shift_db.begin() as conn:
        counted = {item.table: item.rows for item in shift(conn, 3, dry_run=True)}
    assert counted["account"] == 1
    assert snapshot(shift_db) == before


@pytest.mark.parametrize("days", [0, 366, -400])
def test_shift_rejects_zero_and_too_many_days(shift_db, days):
    with shift_db.begin() as conn, pytest.raises(ValueError):
        shift(conn, days)


def test_main_prints_summary_and_reports_bad_days(shift_db, capsys):
    assert main(["--days", "2"], engine=shift_db) == 0
    out = capsys.readouterr().out
    assert "Đã đổi" in out and "tua tới 2 ngày" in out
    assert "docker compose restart ml-service" in out
    assert main(["--days", "-2"], engine=shift_db) == 0
    assert snapshot(shift_db)[0].created_at == CREATED

    assert main(["--days", "1", "--dry-run"], engine=shift_db) == 0
    assert "Sẽ đổi" in capsys.readouterr().out
    assert snapshot(shift_db)[0].created_at == CREATED

    assert main(["--days", "0"], engine=shift_db) == 2
    assert "khác 0" in capsys.readouterr().err
