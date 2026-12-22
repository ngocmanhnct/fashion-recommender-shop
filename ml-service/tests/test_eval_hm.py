"""Test script đánh giá trên dữ liệu H&M: đọc tệp (csv, zip), lấy mẫu, chuyển dữ liệu, báo cáo."""

import csv
import io
import random
import zipfile
from collections import Counter
from datetime import UTC, datetime, timedelta

import numpy as np
import pytest

from app.recommendation import ranker
from app.recommendation.features import ItemVectors
from scripts import eval_hm as ev
from tests import test_ranker as shop

TYPES = [
    (253, "Vest top", "Garment Upper body"),
    (272, "Sneakers", "Shoes"),
    (255, "T-shirt", "Garment Upper body"),
    (306, "Bag", "Accessories"),
]
WORDS = ["cotton", "jersey", "denim", "lace", "linen", "satin", "wool", "fleece"]
END = datetime(2020, 9, 22, tzinfo=UTC)
TRANSACTION_FIELDS = ["t_dat", "customer_id", "article_id", "price", "sales_channel_id"]


def customer_id(index: int) -> str:
    """Mã khách giả dạng mã băm hex 64 ký tự."""
    return f"{index:08x}" + "ab" * 28


def articles_rows() -> list[dict[str, str]]:
    """16 mẫu sản phẩm, mỗi mẫu 2 màu, 4 loại hàng (nửa là giày, túi)."""
    rows = []
    for code in range(1, 17):
        type_no, type_name, group = TYPES[code % 4]
        for colour in range(2):
            rows.append(
                {
                    "article_id": f"0{code * 1000 + colour}",
                    "product_code": str(code),
                    "prod_name": f"{WORDS[code % 8].title()} {type_name} {code}",
                    "product_type_no": str(type_no),
                    "product_type_name": type_name,
                    "product_group_name": group,
                    "colour_group_name": ["Black", "White"][colour],
                    "detail_desc": f"Soft {WORDS[code % 8]} {type_name.lower()} with "
                    f"{WORDS[(code + 3) % 8]} trim",
                }
            )
    rows.append({"article_id": "x", "product_code": "1", "product_type_no": "253"})
    return rows


def transaction_rows(customers: int = 60, seed: int = 7) -> list[dict[str, str]]:
    """Khách mua thường xuyên, vừa, đã bỏ đi; 2 nhóm sản phẩm hay mua cùng."""
    rng = random.Random(seed)
    rows = []
    for index in range(customers):
        kind = index % 3
        visits, last_day = ((8, 1), (4, 40), (2, 400))[kind]
        codes = list(range(1, 9)) if index % 2 == 0 else list(range(9, 17))
        for visit in range(visits):
            day = END - timedelta(days=last_day + (visits - 1 - visit) * rng.randint(15, 30))
            for code in rng.sample(codes, 2):
                rows.append(
                    {
                        "t_dat": f"{day:%Y-%m-%d}",
                        "customer_id": customer_id(index),
                        "article_id": f"0{code * 1000 + rng.randint(0, 1)}",
                        "price": f"{rng.uniform(0.01, 0.06):.6f}",
                        "sales_channel_id": str(1 + visit % 2),
                    }
                )
    bad = {"customer_id": customer_id(0), "sales_channel_id": "2"}
    rows += [
        {**bad, "t_dat": "2020-09-01", "article_id": "0999000", "price": "0.02"},
        {**bad, "t_dat": "ngày lạ", "article_id": "01000", "price": "0.02"},
        {**bad, "t_dat": "2020-09-01", "article_id": "01000", "price": "0"},
    ]
    return rows


def customer_rows(customers: int = 60) -> list[dict[str, str]]:
    """Tuổi của khách, 1/5 khách để trống."""
    return [
        {"customer_id": customer_id(i), "age": "" if i % 5 == 0 else str(18 + (i * 7) % 50)}
        for i in range(customers)
    ]


def to_csv(rows: list[dict[str, str]]) -> str:
    """Nội dung CSV có tiêu đề từ các cột của dòng đầu."""
    fields = list(dict.fromkeys(key for row in rows for key in row))
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fields)
    writer.writeheader()
    writer.writerows(rows)
    return buffer.getvalue()


@pytest.fixture
def raw_dir(tmp_path):
    """Thư mục dữ liệu giả: articles.csv thường, giao dịch và khách nén zip như tải từ Kaggle."""
    raw = tmp_path / "raw"
    raw.mkdir()
    (raw / "articles.csv").write_text(to_csv(articles_rows()), encoding="utf-8")
    with zipfile.ZipFile(raw / "transactions_train.csv.zip", "w") as archive:
        archive.writestr("transactions_train.csv", to_csv(transaction_rows()))
    with zipfile.ZipFile(raw / "customers.zip", "w") as archive:
        archive.writestr("customers.csv", to_csv(customer_rows()))
    return raw


SMALL_RUN = ["--sample", "1000", "--rounds", "50", "--stability-rounds", "2", "--max-cases", "25"]


def test_report_end_to_end(raw_dir, tmp_path, monkeypatch):
    result = tmp_path / "ket-qua.md"
    monkeypatch.setattr(ev, "RAW_DIR", raw_dir)
    monkeypatch.setattr(ev, "RESULT_DIR", tmp_path)
    assert ev.main(SMALL_RUN) == 0
    report = result.read_text(encoding="utf-8")
    assert report.startswith("# Đánh giá trên dữ liệu mua hàng thật: H&M (Kaggle)\n")
    assert "Chỉ giữ nhóm hàng" not in report
    assert "Loại hàng nhiều lượt mua nhất" in report
    assert "| T-shirt |" in report and "| Sneakers |" in report
    assert "Mẫu 100,0% khách" in report
    assert "60 khách" in report
    assert "### Tuần kiểm định 08/09–14/09/2020" in report
    assert "### Tuần kiểm tra 15/09–21/09/2020 (kết quả)" in report
    # Dữ liệu giả quá ít để học mô hình xếp hạng: chỉ so công thức với bán chạy.
    assert "Mô hình xếp hạng: chưa đủ dữ liệu để học" in report
    assert ev.RANKER not in report
    assert f"| {ev.FORMULA} |" in report
    assert f"| Công thức hybrid − {ev.RECENT_POPULAR} |" in report
    # Từng nguồn riêng lẻ chỉ đo ở tuần kiểm tra.
    assert report.count("| Đang bán chạy |") == 1
    assert "Độ tuổi trong từng nhóm" in report
    assert "Độ ổn định" in report
    assert "Kiểm tra trên tương lai" in report
    assert "Bỏ 1 dòng: Sản phẩm không có trong articles.csv." in report
    assert "Bỏ 1 dòng: Ngày không đọc được." in report
    assert "Bỏ 1 dòng: Giá không dương." in report


def test_report_only_shoes_bags_accessories(raw_dir, tmp_path, monkeypatch):
    monkeypatch.setattr(ev, "RAW_DIR", raw_dir)
    monkeypatch.setattr(ev, "RESULT_DIR", tmp_path)
    # Hạ ngưỡng để mô hình xếp hạng học được trên dữ liệu giả rất nhỏ.
    monkeypatch.setattr(ranker, "MIN_POSITIVES", 1)
    assert ev.main([*SMALL_RUN, "--products", "shoes-bags-accessories"]) == 0
    # Ghi tệp riêng, không đè kết quả của mọi sản phẩm.
    assert not (tmp_path / "ket-qua.md").exists()
    report = (tmp_path / "ket-qua-giay-tui-phu-kien.md").read_text(encoding="utf-8")
    assert report.startswith(
        "# Đánh giá trên dữ liệu mua hàng thật: H&M (Kaggle), chỉ giày, túi, phụ kiện\n"
    )
    assert "Chỉ giữ nhóm hàng Accessories, Bags, Shoes của H&M (giày, túi, phụ kiện" in report
    assert "| Sneakers |" in report and "| Bag |" in report
    assert "T-shirt" not in report and "Vest top" not in report
    assert "mô hình xếp hạng học trên chính phần này" in report
    assert f"| {ev.RANKER} |" in report
    assert f"| Mô hình xếp hạng − {ev.FORMULA} |" in report
    assert "Mô hình xếp hạng học trên 5 tuần" in report
    assert "Kiểm tra trên tương lai" in report


def test_build_shop_keeps_only_chosen_groups():
    articles = ev.load_articles(articles_rows())
    assert (articles[1000].group, articles[1000].type_name) == ("Shoes", "Sneakers")
    rows = [
        {
            "t_dat": "2020-01-02",
            "customer_id": customer_id(1),
            "article_id": article_id,
            "price": "0.02",
            "sales_channel_id": "1",
        }
        for article_id in ("01000", "02000", "03000", "03001")
    ]
    shop = ev.build_shop(rows, articles, 1000, frozenset({"Shoes", "Accessories"}))
    # Mẫu 2 (T-shirt) ngoài nhóm hàng; 2 màu của mẫu 3 (Bag) gộp thành 1 sản phẩm.
    assert shop.outside == 1 and shop.lines == 3
    assert [i.id for i in shop.items] == [1, 3]
    assert shop.types == Counter({"Bag": 2, "Sneakers": 1})
    assert ev.build_shop(rows, articles, 1000).outside == 0


def test_build_shop_maps_orders_and_products():
    articles = ev.load_articles(articles_rows())
    assert len(articles) == 32  # dòng mã hỏng bị bỏ
    rows = [
        {
            "t_dat": "2020-01-02",
            "customer_id": customer_id(1),
            "article_id": "01000",
            "price": "0.02",
            "sales_channel_id": "2",
        },
        {
            "t_dat": "2020-01-02",
            "customer_id": customer_id(1),
            "article_id": "01001",
            "price": "0.04",
            "sales_channel_id": "2",
        },
        {
            "t_dat": "2020-01-02",
            "customer_id": customer_id(1),
            "article_id": "02000",
            "price": "0.03",
            "sales_channel_id": "1",
        },
        {
            "t_dat": "2020-01-01",
            "customer_id": customer_id(999),
            "article_id": "02000",
            "price": "0.03",
            "sales_channel_id": "1",
        },
    ]
    shop = ev.build_shop(rows, articles, per_mille=500)
    # Khách 999 ngoài mẫu 50%; 2 màu của mẫu 1 gộp thành 1 sản phẩm; 2 kênh = 2 đơn.
    assert len(shop.accounts) == 1
    assert [o.products for o in shop.orders] == [{1: 2}, {2: 1}]
    assert shop.totals[shop.orders[0].id] == 60_000
    assert [(i.id, i.category_id, i.price) for i in shop.items] == [
        (1, 272, 30_000),
        (2, 255, 30_000),
    ]
    assert shop.lines == 3


def test_time_split_only_sees_the_past():
    articles = ev.load_articles(articles_rows())
    rows = [
        {
            "t_dat": day,
            "customer_id": customer_id(1),
            "article_id": art,
            "price": "0.02",
            "sales_channel_id": "1",
        }
        for day, art in (("2020-09-01", "01000"), ("2020-09-20", "02000"), ("2020-09-21", "01000"))
    ]
    rows.append(
        {
            "t_dat": "2020-09-21",
            "customer_id": customer_id(2),
            "article_id": "03000",
            "price": "0.02",
            "sales_channel_id": "1",
        }
    )
    shop = ev.build_shop(rows, articles, per_mille=1000)
    cutoff = datetime(2020, 9, 16, tzinfo=UTC)
    # Khách 2 chưa mua gì trước mốc nên không có ca; khách 1 mua lại sản phẩm 1 không tính.
    (case,) = ranker.cases_at(shop.orders, cutoff, cutoff + timedelta(days=7))
    assert case.signals.purchased == {1}
    assert case.targets == {2}
    assert case.signals.now == cutoff
    model = ranker.model_at(ItemVectors(shop.items), shop.items, shop.orders, cutoff)
    assert model.snapshot(cutoff).sold_all.tolist() == [1, 0, 0]
    assert ev.recent_popular(shop.orders, datetime(2020, 9, 22, tzinfo=UTC), 7) == [1, 2, 3]


def test_feature_importance_shuffles_each_group(monkeypatch):
    # Cửa hàng giả của test mô hình xếp hạng: đủ dữ liệu để học khi hạ ngưỡng như test đó.
    monkeypatch.setattr(ranker, "MIN_POSITIVES", shop.WORLD_MIN_POSITIVES)
    vectors, orders, ages = shop.make_world()
    learned = ranker.train(vectors, shop.ITEMS, orders, ages, shop.END)
    model = ranker.model_at(vectors, shop.ITEMS, orders, shop.END, ranker.age_bands(ages))
    cases = ranker.cases_at(orders, shop.END, shop.END + timedelta(days=7), ages)
    lines = ev.feature_importance(model, learned, cases, 50)
    assert lines[0].startswith("Đủ đặc trưng: tỷ lệ trúng ")
    assert len(lines) == 4 + len(ranker.FEATURE_GROUPS)
    assert sum(line.startswith("| Nhóm tuổi |") for line in lines) == 1
    assert ev.feature_importance(model, learned, [], 50) == ["Không có ứng viên nào để đo."]


def test_top_hits_takes_k_best_candidates_per_customer():
    # Khách 0: món mua đứng thứ K + 1 (trượt); khách 1: món mua có điểm cao nhất (trúng).
    groups = np.array([0] * (ev.K + 1) + [1, 1])
    labels = np.array([0] * ev.K + [1] + [0, 1])
    score = np.array([float(ev.K + 1 - i) for i in range(ev.K + 1)] + [0.1, 0.9])
    assert ev._top_hits(groups, labels, score, 3).tolist() == [0.0, 1.0, 0.0]


def test_open_csv_errors(tmp_path):
    with zipfile.ZipFile(tmp_path / "articles.zip", "w") as archive:
        archive.writestr("ghi-chu.txt", "không có csv")
    with pytest.raises(FileNotFoundError), ev.open_csv(tmp_path, "articles"):
        pass
    with pytest.raises(FileNotFoundError), ev.open_csv(tmp_path, "customers"):
        pass


def test_data_size_report(raw_dir, tmp_path, monkeypatch):
    monkeypatch.setattr(ev, "RAW_DIR", raw_dir)
    monkeypatch.setattr(ev, "RESULT_DIR", tmp_path)
    assert ev.main(["--data-size", "--rounds", "50"]) == 0
    # Ghi tệp riêng, không chạy báo cáo thường.
    assert not (tmp_path / "ket-qua.md").exists()
    report = (tmp_path / ev.DATA_SIZE_RESULT).read_text(encoding="utf-8")
    assert report.startswith("# Cần bao nhiêu dữ liệu để mô hình xếp hạng hơn công thức (H&M)\n")
    assert "Mẫu 5,0% khách (50 khách)" in report
    assert "3 tuần kiểm định từ 25/08 đến 14/09/2020" in report
    rows = [line for line in report.splitlines() if line.startswith("| ") and "%" in line]
    assert [row.split(" (")[0] for row in rows[1:]] == ["| 0,2%", "| 0,5%", "| 1,0%", "| 2,5%"]
    assert any(row.endswith(("tốt hơn |", "kém hơn |", "chưa phân biệt được |")) for row in rows)
    assert "ít nhất 5.000 lượt (`ranker.MIN_POSITIVES`)" in report


def test_data_size_parts():
    assert (
        ev._size_row(2, [3, 5], [], 10)
        == "| 0,2% (4 khách) | 0 | — | — | — | — | — | — | chưa học được |"
    )
    weeks = [
        ev.PartWeek(300, np.array([1.0, 1.0, 0.0]), np.array([0.0, 1.0, 0.0])),
        ev.PartWeek(500, np.array([0.0, 0.0]), np.array([1.0, 0.0])),
    ]
    row = ev._size_row(25, [40], weeks, 50)
    assert row.startswith(
        "| 2,5% (40 khách) | 2 (1 lần kém hơn) | 400 | 5 | 40,0% | 40,0% | +0,0 |"
    )
    assert ev.evaluate_data_size(ev.Shop([], [], {}, {}), {}, 50, 10).startswith("Không có")


def test_data_size_needs_all_products(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(ev, "RAW_DIR", tmp_path / "khong-co")
    with pytest.raises(SystemExit) as exit_info:
        ev.main(["--data-size", "--products", "shoes-bags-accessories"])
    assert exit_info.value.code == 2
    assert (
        "--data-size, --repurchase và --formula-grid chỉ dùng với mọi sản phẩm"
        in capsys.readouterr().err
    )


def test_repurchase_and_data_size_together_rejected(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(ev, "RAW_DIR", tmp_path / "khong-co")
    with pytest.raises(SystemExit) as exit_info:
        ev.main(["--data-size", "--repurchase"])
    assert exit_info.value.code == 2
    assert "chọn 1 trong --data-size, --repurchase và --formula-grid" in capsys.readouterr().err


def test_formula_grid_rejected_with_other_mode(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(ev, "RAW_DIR", tmp_path / "khong-co")
    with pytest.raises(SystemExit) as exit_info:
        ev.main(["--formula-grid", "--repurchase"])
    assert exit_info.value.code == 2
    assert "chọn 1 trong" in capsys.readouterr().err


def test_formula_grid_covers_default_weights():
    grid = ev.formula_grid()
    sizes = [len(values) for values in ev.FORMULA_GRID.values()]
    assert len(grid) == int(np.prod(sizes)) == len(set(grid))
    assert ev.DEFAULT_WEIGHTS in grid
    # Chỉ 4 trọng số trong lưới thay đổi.
    assert {w.interest for w in grid} == {ev.DEFAULT_WEIGHTS.interest}
    assert {w.style for w in grid} == {ev.DEFAULT_WEIGHTS.style}


def test_grid_hits_match_recommender():
    vectors, orders, ages = shop.make_world()
    model = ranker.model_at(vectors, shop.ITEMS, orders, shop.END, ranker.age_bands(ages))
    cases = ranker.cases_at(orders, shop.END, shop.END + timedelta(days=7), ages)
    assert cases
    grid = [
        ev.DEFAULT_WEIGHTS,
        ev.replace(ev.DEFAULT_WEIGHTS, content=1.0, copurchase=1.0, popular=0.0, trending=0.5),
        ev.replace(ev.DEFAULT_WEIGHTS, content=0.35, copurchase=0.1, popular=0.3, trending=4.0),
    ]
    hits = ev.grid_hits(model, cases, grid)
    for row, weights in zip(hits, grid, strict=True):
        expected, _, _ = ev.case_scores(
            cases, lambda case, w=weights: ev._ids(model, case, w, None)
        )
        assert row.tolist() == expected.tolist()


def test_formula_grid_report(raw_dir, tmp_path, monkeypatch):
    monkeypatch.setattr(ev, "RAW_DIR", raw_dir)
    monkeypatch.setattr(ev, "RESULT_DIR", tmp_path)
    assert ev.main([*SMALL_RUN, "--formula-grid"]) == 0
    assert not (tmp_path / "ket-qua.md").exists()
    report = (tmp_path / ev.FORMULA_GRID_RESULT).read_text(encoding="utf-8")
    assert report.startswith("# Chọn lại trọng số công thức (5.2) trên dữ liệu mua hàng thật H&M\n")
    assert "## Tuần kiểm định 08/09–14/09/2020" in report
    assert "## Tuần kiểm tra 15/09–21/09/2020 (kết quả, đo 1 lần)" in report
    # Dữ liệu giả không có khách mua ở tuần kiểm định: giữ bộ mặc định, vẫn đo tuần kiểm tra.
    assert "Không có khách nào ở tuần kiểm định" in report
    assert (
        "Bộ chọn: content | copurchase | popular | trending = 0,70 | 0,20 | 0,10 | 1,00." in report
    )
    assert f"| {ev.TUNED_FORMULA} |" in report
    assert f"| {ev.FORMULA} |" in report


def test_grid_table_picks_best_and_ranks_default():
    grid = [
        ev.replace(ev.DEFAULT_WEIGHTS, content=1.0),
        ev.DEFAULT_WEIGHTS,
        ev.replace(ev.DEFAULT_WEIGHTS, trending=4.0),
    ]
    hits = np.array([[1.0, 0.0, 0.0, 0.0], [1.0, 1.0, 0.0, 0.0], [1.0, 1.0, 1.0, 0.0]])
    best, lines = ev.grid_table(grid, hits, 50)
    assert best == grid[2]
    assert lines[0] == "4 khách, 3 bộ trọng số. 3 bộ tốt nhất:"
    assert lines[2] == "| Hạng | content | copurchase | popular | trending | Tỷ lệ trúng |"
    assert lines[4] == "| 1 | 0,70 | 0,20 | 0,10 | 4,00 | 75,0% |"
    assert lines[6] == "| 3 | 1,00 | 0,20 | 0,10 | 1,00 | 25,0% |"
    assert lines[-1].startswith("Bộ mặc định (0,70 | 0,20 | 0,10 | 1,00) đứng hạng 2, trúng 50,0%.")
    assert "hơn bộ mặc định +25,0 điểm %" in lines[-1]


def test_repurchase_report(raw_dir, tmp_path, monkeypatch):
    monkeypatch.setattr(ev, "RAW_DIR", raw_dir)
    monkeypatch.setattr(ev, "RESULT_DIR", tmp_path)
    monkeypatch.setattr(ranker, "MIN_POSITIVES", 1)
    assert ev.main([*SMALL_RUN, "--repurchase"]) == 0
    # Ghi tệp riêng, không đè kết quả chính.
    assert not (tmp_path / "ket-qua.md").exists()
    report = (tmp_path / ev.REPURCHASE_RESULT).read_text(encoding="utf-8")
    assert report.startswith("# Đánh giá trên dữ liệu H&M, tính cả sản phẩm mua lại\n")
    assert "KỂ CẢ món khách đã mua trước đó" in report
    assert "### Tuần kiểm định 08/09–14/09/2020" in report
    assert "### Tuần kiểm tra 15/09–21/09/2020 (kết quả)" in report
    assert "Thử các cấu hình trộn" in report
    # Chỉ thử cấu hình trộn ở tuần kiểm định.
    assert report.count("Thử các cấu hình trộn") == 1
    assert "sản phẩm khách mua trong tuần là món đã mua trước mốc" in report
    assert "| Mô hình xếp hạng, chỉ món mới (như website) |" in report
    assert f"| {ev.REBUY} |" in report and f"| {ev.POPULAR_ALL} |" in report
    assert "| Mô hình + mua lại (" in report
    assert "Phân nhóm" not in report


def test_past_purchases_and_mixed():
    now = datetime(2020, 9, 15, tzinfo=UTC)
    signals = ranker.UserSignals(1, now=now)
    signals.buy(5, now - timedelta(days=20))
    signals.buy(3, now - timedelta(days=2))
    signals.buy(4, now - timedelta(days=2))
    signals.buy(9, now - timedelta(days=40))
    assert ev.past_purchases(signals, None) == [3, 4, 5, 9]
    assert ev.past_purchases(signals, 7) == [3, 4]
    assert ev.past_purchases(signals, 28) == [3, 4, 5]
    assert ev.past_purchases(ranker.UserSignals(2, now=now), 7) == []
    rest = list(range(1, 30))
    mix = ev.mixed([3, 4, 5], rest, 2)
    assert mix[:2] == [3, 4] and len(mix) == ev.K and len(set(mix)) == ev.K
    assert 5 in mix  # món thứ 3 vẫn có thể có mặt nhờ phần lấp
    assert ev.mixed([], [1, 2], 4) == [1, 2]
    assert "mọi món đã mua" in ev._mix_name(3, None)
    assert "món mua trong 7 ngày" in ev._mix_name(3, 7)


def test_main_without_files(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(ev, "RAW_DIR", tmp_path / "khong-co")
    assert ev.main([]) == 1
    assert "Không thấy articles.csv" in capsys.readouterr().err


@pytest.mark.parametrize(
    "args",
    [
        ["--sample", "0"],
        ["--sample", "1001"],
        ["--rounds", "0"],
        ["--stability-rounds", "0"],
        ["--max-cases", "-1"],
    ],
)
def test_main_rejects_out_of_range_arguments(args, tmp_path, monkeypatch, capsys):
    # Thư mục không có tệp: nếu không bị chặn ở bước kiểm tra, main trả 1 chứ không đọc dữ liệu thật.
    monkeypatch.setattr(ev, "RAW_DIR", tmp_path / "khong-co")
    with pytest.raises(SystemExit) as exit_info:
        ev.main(args)
    assert exit_info.value.code == 2
    assert "phải từ" in capsys.readouterr().err


def test_helpers():
    assert ev.in_sample(customer_id(49), 50)
    assert not ev.in_sample(customer_id(50), 50)
    assert not ev.in_sample("không-phải-hex", 1000)
    assert ev._decimal(1234.56, 1) == "1.234,6"
    assert ev._signed(-0.0123) == "−1,2"
    assert ev._band(24) == "Dưới 25" and ev._band(70) == "Từ 55"
    low, high = ev.bootstrap_ci(np.array([1.0] * 30 + [0.0] * 70), 500)
    assert low < 0.3 < high
    assert ev.bootstrap_ci(np.array([]), 10) == (0.0, 0.0)
    assert ev.load_ages(customer_rows(10), {customer_id(1): 7, customer_id(5): 8}) == {7: 25}


def test_run_without_orders_and_too_few_customers():
    empty = ev.Shop([], [], {}, {})
    assert ev.run(empty, {}, 50, 10, 1, 10) == "Không có giao dịch nào của khách trong mẫu."
    assert ev.run_repurchase(empty, {}, 50, 10, 10).startswith("Không có giao dịch")
    articles = ev.load_articles(articles_rows())
    rows = [
        {
            "t_dat": "2020-01-02",
            "customer_id": customer_id(1),
            "article_id": "01000",
            "price": "0.02",
            "sales_channel_id": "1",
        }
    ]
    shop = ev.build_shop(rows, articles, per_mille=1000)
    end = datetime(2020, 1, 3, tzinfo=UTC)
    assert "Chưa đủ dữ liệu" in ev.evaluate_segmentation(shop, {}, end, end, 1)
