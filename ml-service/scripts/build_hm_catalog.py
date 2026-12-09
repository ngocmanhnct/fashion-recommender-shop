"""Dựng danh mục sản phẩm mẫu của website từ dữ liệu H&M (Kaggle).

Vì sao: mô hình gợi ý và phân nhóm được đánh giá trên hành vi mua thật của H&M
(scripts/eval_hm.py), nên từ 04/12/2026 website bán đúng các sản phẩm H&M đó thay cho bộ mẫu Tiki,
để số đo ngoại tuyến và hàng trên website cùng một nguồn. Mạnh chọn đưa tập con nhỏ này lên repo
và máy chủ dùng thử, chỉ để học tập, chấm tiểu luận (luật cuộc thi: 7A phi thương mại, 7B không
chia sẻ lại; xem data/hm/README.md). Tệp ghi riêng ở backend/src/main/resources/seed/hm-catalog.json
nên muốn gỡ thì xóa tệp đó và đổi app.catalog-seed.location về tiki-catalog.json (vẫn giữ).

Cách chọn và ánh xạ (cùng ánh xạ sản phẩm với eval_hm.py: 1 product_code = 1 sản phẩm):
- Chỉ giữ hàng người lớn (index_group_name Ladieswear, Divided = nữ; Menswear = nam) thuộc nhóm
  giày, túi, phụ kiện, vớ, cùng loại hàng với website. Loại hàng H&M (product_type_name, thêm từ
  khóa trong prod_name khi 1 loại gồm nhiều kiểu, vd Bag) đổi sang tên danh mục tiếng Việt của
  website (CATEGORY_RULES), nên ảnh minh họa theo danh mục, cây khảo sát và dữ liệu mô phỏng vẫn
  dùng được. Loại hàng không có danh mục tương ứng (trang sức, cà vạt, đồng hồ...) thì bỏ.
- Quần áo người lớn (CLOTHING_GROUPS) vào các danh mục quần áo (Áo thun, Quần dài, Váy đầm...),
  có tầng "Kích cỡ" S–XL (Mạnh chọn 04/12/2026).
- Mỗi danh mục lấy PER_CATEGORY (100) sản phẩm mua nhiều nhất trên toàn bộ dữ liệu (WINDOW_DAYS
  None). Bản đầu 04/12 chỉ giày, túi, phụ kiện, 25 sản phẩm, 365 ngày: 777 sản phẩm.
- Tên prod_name (tên viết hoa toàn bộ đổi về hoa chữ đầu) và mô tả detail_desc giữ tiếng Anh
  như H&M; thương hiệu "H&M".
- Biến thể: mỗi màu (article_id) đã bán trong cửa sổ là 1 giá trị tầng "Màu sắc" (tên màu dịch
  sang tiếng Việt, tối đa MAX_COLORS màu bán nhiều nhất); sản phẩm không phải giày chỉ có 1 màu thì
  không phân loại (1 biến thể, như admin tự nhập). Dữ liệu không có cỡ giày: giày có thêm
  tầng "Kích cỡ" với các cỡ thường gặp, như Quản trị viên tự khai khi nhập hàng.
- Giá: trung vị giá bán trong cửa sổ nhân PRICE_VND rồi làm tròn nghìn đồng. Giá trong bộ dữ liệu
  đã được H&M quy đổi về thang riêng, nên đây là giá tương đối, không phải giá thật. Tồn kho là số
  giả cố định theo mã như bộ mẫu Tiki.

Chạy trong ml-service/ (đọc transactions_train.csv 3,5 GB mất vài phút):
    uv run python -m scripts.build_hm_catalog
Không sửa tay tệp JSON: sửa script rồi chạy lại. Danh mục mẫu chỉ nạp khi cửa hàng chưa có sản
phẩm nào (CatalogSeedInitializer), nên CSDL đã nạp Tiki phải xóa rồi nạp lại.
"""

import argparse
import hashlib
import json
import statistics
import sys
from array import array
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

from scripts.eval_hm import open_csv

REPO_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = REPO_ROOT / "data" / "hm" / "raw"
OUT_FILE = REPO_ROOT / "backend" / "src" / "main" / "resources" / "seed" / "hm-catalog.json"
# Ảnh thật do data/hm/anh_hm.py dựng (1 ảnh mỗi sản phẩm, tên = article_id 10 chữ số).
IMAGE_DIR = REPO_ROOT / "frontend" / "public" / "anh-hm"
IMAGE_URL_PREFIX = "/anh-hm/"
SOURCE = (
    "H&M Personalized Fashion Recommendations (Kaggle, H&M Group 2022). Luật cuộc thi: chỉ dùng "
    "phi thương mại cho học thuật, giáo dục (7A). Tập con nhỏ chỉ dùng để học tập, chấm tiểu luận; "
    "tên, mô tả, màu, lượt mua lấy từ dữ liệu; giá quy đổi tương đối, cỡ giày và tồn kho sinh thêm."
)
BRAND = "H&M"
PER_CATEGORY: int | None = 100  # None: không giới hạn
WINDOW_DAYS: int | None = None  # None: toàn bộ dữ liệu
MAX_COLORS = 6
MAX_STOCK = 40
PRICE_VND = 10_000_000
MIN_PRICE_VND = 29_000
MAX_DESCRIPTION = 300
COLOR_TIER = "Màu sắc"
SIZE_TIER = "Kích cỡ"
MEN_SIZES = ("39", "40", "41", "42", "43")
WOMEN_SIZES = ("35", "36", "37", "38", "39")

GENDER_OF_INDEX = {"Ladieswear": "nữ", "Divided": "nữ", "Menswear": "nam"}
GROUPS = {"Shoes", "Bags", "Accessories", "Socks & Tights"}
# Quần áo (Mạnh chọn 04/12/2026): thêm danh mục quần áo, mỗi danh mục tối đa PER_CATEGORY món.
CLOTHING_GROUPS = {
    "Garment Upper body",
    "Garment Lower body",
    "Garment Full body",
    "Underwear",
    "Swimwear",
    "Nightwear",
}


@dataclass(frozen=True)
class Rule:
    """Ánh xạ 1 loại hàng H&M sang danh mục website.

    category: tên danh mục; "{g}" thay bằng "nam"/"nữ". keywords: chỉ khớp khi prod_name chứa
    1 trong các từ (rỗng = luôn khớp). gender: chỉ áp dụng cho giới tính này (None = cả hai).
    """

    category: str
    keywords: tuple[str, ...] = ()
    gender: str | None = None


# Thứ tự trong mỗi loại có ý nghĩa: luật đầu tiên khớp được dùng, luật không từ khóa để cuối.
CATEGORY_RULES: dict[str, tuple[Rule, ...]] = {
    "Sneakers": (Rule("Giày thể thao {g}"),),
    "Boots": (Rule("Giày boots {g}"),),
    "Bootie": (Rule("Giày boots {g}"),),
    "Sandals": (Rule("Sandal {g}"),),
    "Flip flop": (Rule("Dép {g}"),),
    "Slippers": (Rule("Dép {g}"),),
    "Heels": (Rule("Giày cao gót nữ", gender="nữ"),),
    "Pumps": (Rule("Giày cao gót nữ", gender="nữ"),),
    "Heeled sandals": (Rule("Giày cao gót nữ", gender="nữ"),),
    "Wedge": (Rule("Giày đế xuồng nữ", gender="nữ"),),
    "Ballerinas": (Rule("Giày búp bê nữ", gender="nữ"),),
    "Flat shoe": (Rule("Giày lười {g}"),),
    "Flat shoes": (Rule("Giày lười {g}"),),
    "Other shoe": (
        Rule("Giày boots {g}", ("boot",)),
        Rule("Giày thể thao {g}", ("sneaker", "trainer")),
        Rule("Giày lười {g}", ("loafer", "car shoe", "moccasin", "slip-on", "flatshoe")),
        Rule("Giày đế xuồng nữ", ("espadrille",), gender="nữ"),
        Rule("Giày tây nam", ("derby", "brogue", "oxford", "shoe"), gender="nam"),
    ),
    "Bag": (
        Rule("Balo thời trang", ("backpack", "back pack", "rucksack", " bp")),
        Rule("Túi đựng đồ du lịch", ("weekend", "gym", "sports bag", "duffel")),
        Rule("Phụ kiện du lịch", ("cosmetic", "toiletry", "wash bag", "pouch", "case")),
        Rule("Túi đeo chéo {g}", ("cross", "bumbag", "bum bag", "belt bag", "waist")),
        Rule("Túi tote nữ", ("shopper", "tote"), gender="nữ"),
        Rule("Túi xách {g}"),
    ),
    "Backpack": (Rule("Balo thời trang"),),
    "Cross-body bag": (Rule("Túi đeo chéo {g}"),),
    "Shoulder bag": (Rule("Túi xách {g}"),),
    "Tote bag": (Rule("Túi tote nữ", gender="nữ"), Rule("Túi xách nam")),
    "Weekend/Gym bag": (Rule("Túi đựng đồ du lịch"),),
    "Wallet": (Rule("Ví {g}"),),
    "Belt": (Rule("Thắt lưng {g}"),),
    "Hat/beanie": (Rule("Nón {g}"),),
    "Hat/brim": (Rule("Nón {g}"),),
    "Cap/peaked": (Rule("Nón {g}"),),
    "Beanie": (Rule("Nón {g}"),),
    "Bucket hat": (Rule("Nón {g}"),),
    "Cap": (Rule("Nón {g}"),),
    "Felt hat": (Rule("Nón {g}"),),
    "Straw hat": (Rule("Nón {g}"),),
    "Sunglasses": (Rule("Kính mát"),),
    "Eyeglasses": (Rule("Gọng kính"),),
    "Scarf": (Rule("Khăn"),),
    "Gloves": (Rule("Găng tay"),),
    "Hair clip": (Rule("Phụ kiện tóc"),),
    "Hair string": (Rule("Phụ kiện tóc"),),
    "Hair ties": (Rule("Phụ kiện tóc"),),
    "Hair/alice band": (Rule("Phụ kiện tóc"),),
    "Alice band": (Rule("Phụ kiện tóc"),),
    "Hairband": (Rule("Phụ kiện tóc"),),
    "Headband": (Rule("Phụ kiện tóc"),),
    "Umbrella": (Rule("Phụ kiện du lịch"),),
    "Socks": (Rule("Vớ {g}"),),
    # Quần áo
    "T-shirt": (Rule("Áo thun {g}"),),
    "Top": (Rule("Áo thun {g}"),),
    "Vest top": (Rule("Áo thun {g}"),),
    "Polo shirt": (Rule("Áo thun {g}"),),
    "Bodysuit": (Rule("Áo thun {g}"),),
    "Shirt": (Rule("Áo sơ mi {g}"),),
    "Blouse": (Rule("Áo sơ mi {g}"),),
    "Sweater": (Rule("Áo len, áo nỉ {g}"),),
    "Cardigan": (Rule("Áo len, áo nỉ {g}"),),
    "Hoodie": (Rule("Áo len, áo nỉ {g}"),),
    "Jacket": (Rule("Áo khoác {g}"),),
    "Coat": (Rule("Áo khoác {g}"),),
    "Blazer": (Rule("Áo khoác {g}"),),
    "Outdoor Waistcoat": (Rule("Áo khoác {g}"),),
    "Tailored Waistcoat": (Rule("Áo khoác {g}"),),
    "Trousers": (Rule("Quần dài {g}"),),
    "Leggings/Tights": (Rule("Quần dài {g}"),),
    "Dungarees": (Rule("Quần dài {g}"),),
    "Outdoor trousers": (Rule("Quần dài {g}"),),
    "Shorts": (Rule("Quần short {g}"),),
    "Dress": (Rule("Váy đầm nữ", gender="nữ"),),
    "Jumpsuit/Playsuit": (Rule("Váy đầm nữ", gender="nữ"), Rule("Quần dài nam")),
    "Skirt": (Rule("Chân váy nữ", gender="nữ"),),
    "Bra": (Rule("Đồ lót nữ", gender="nữ"),),
    "Underwear bottom": (Rule("Đồ lót {g}"),),
    "Underwear body": (Rule("Đồ lót {g}"),),
    "Underwear set": (Rule("Đồ lót {g}"),),
    "Long John": (Rule("Đồ lót {g}"),),
    "Bikini top": (Rule("Đồ bơi nữ", gender="nữ"),),
    "Swimwear bottom": (Rule("Đồ bơi {g}"),),
    "Swimsuit": (Rule("Đồ bơi {g}"),),
    "Swimwear set": (Rule("Đồ bơi {g}"),),
    "Pyjama set": (Rule("Đồ ngủ {g}"),),
    "Pyjama bottom": (Rule("Đồ ngủ {g}"),),
    "Pyjama jumpsuit/playsuit": (Rule("Đồ ngủ {g}"),),
    "Night gown": (Rule("Đồ ngủ nữ", gender="nữ"),),
    "Robe": (Rule("Đồ ngủ {g}"),),
}

CLOTHING_CATEGORIES = ("Áo ", "Quần ", "Váy ", "Chân váy ", "Đồ lót ", "Đồ bơi ", "Đồ ngủ ")
CLOTHING_SIZES = ("S", "M", "L", "XL")

SHOE_CATEGORIES = (
    "Giày thể thao",
    "Giày boots",
    "Giày cao gót",
    "Giày đế xuồng",
    "Giày búp bê",
    "Giày lười",
    "Giày tây",
    "Sandal",
)

COLOR_VI = {
    "Black": "Đen",
    "White": "Trắng",
    "Off White": "Trắng ngà",
    "Grey": "Xám",
    "Light Grey": "Xám nhạt",
    "Dark Grey": "Xám đậm",
    "Beige": "Be",
    "Light Beige": "Be nhạt",
    "Dark Beige": "Be đậm",
    "Greyish Beige": "Be xám",
    "Yellowish Brown": "Nâu vàng",
    "Brown": "Nâu",
    "Dark Brown": "Nâu đậm",
    "Gold": "Vàng kim",
    "Silver": "Bạc",
    "Bronze/Copper": "Đồng",
    "Red": "Đỏ",
    "Dark Red": "Đỏ đậm",
    "Light Red": "Đỏ nhạt",
    "Pink": "Hồng",
    "Light Pink": "Hồng nhạt",
    "Dark Pink": "Hồng đậm",
    "Other Pink": "Hồng khác",
    "Orange": "Cam",
    "Light Orange": "Cam nhạt",
    "Dark Orange": "Cam đậm",
    "Yellow": "Vàng",
    "Light Yellow": "Vàng nhạt",
    "Dark Yellow": "Vàng đậm",
    "Other Yellow": "Vàng khác",
    "Green": "Xanh lá",
    "Light Green": "Xanh lá nhạt",
    "Dark Green": "Xanh lá đậm",
    "Greenish Khaki": "Kaki xanh",
    "Blue": "Xanh dương",
    "Light Blue": "Xanh dương nhạt",
    "Dark Blue": "Xanh navy",
    "Turquoise": "Xanh ngọc",
    "Light Turquoise": "Xanh ngọc nhạt",
    "Dark Turquoise": "Xanh ngọc đậm",
    "Purple": "Tím",
    "Light Purple": "Tím nhạt",
    "Dark Purple": "Tím đậm",
    "Transparent": "Trong suốt",
}


@dataclass(frozen=True)
class Article:
    """Phần cần dùng của 1 dòng articles.csv (1 màu của 1 mẫu sản phẩm)."""

    article_id: int
    product_code: int
    name: str
    description: str
    category: str
    color: str


def category_of(row: dict[str, str]) -> str | None:
    """Tên danh mục website của 1 dòng articles.csv; None nếu không thuộc hàng website bán."""
    gender = GENDER_OF_INDEX.get((row.get("index_group_name") or "").strip())
    group = (row.get("product_group_name") or "").strip()
    if gender is None or group not in GROUPS | CLOTHING_GROUPS:
        return None
    name = " " + (row.get("prod_name") or "").strip().lower()
    for rule in CATEGORY_RULES.get((row.get("product_type_name") or "").strip(), ()):
        if rule.gender not in (None, gender):
            continue
        if rule.keywords and not any(word in name for word in rule.keywords):
            continue
        return rule.category.replace("{g}", gender)
    return None


def clean_name(name: str) -> str:
    """Gộp khoảng trắng; tên viết hoa toàn bộ (vd "NAV MINI BACK PACK") đổi về hoa chữ đầu."""
    name = " ".join((name or "").split())
    return name.title() if name.isupper() else name


def color_vi(name: str) -> str:
    """Tên màu tiếng Việt; màu chưa có trong bảng thì giữ tên gốc."""
    name = (name or "").strip()
    return COLOR_VI.get(name, name or "Khác")


def clean_description(text: str) -> str | None:
    """Gộp khoảng trắng, cắt về hết từ ở MAX_DESCRIPTION ký tự."""
    text = " ".join((text or "").split())
    if not text:
        return None
    if len(text) > MAX_DESCRIPTION:
        cut = text[:MAX_DESCRIPTION]
        text = cut[: cut.rfind(" ")].rstrip(" ,.-:;") + "…"
    return text


def load_articles(rows) -> dict[int, Article]:
    """article_id → Article, chỉ các dòng thuộc danh mục website."""
    result = {}
    for row in rows:
        category = category_of(row)
        if category is None:
            continue
        try:
            article_id = int(row["article_id"])
            code = int(row["product_code"])
        except (KeyError, TypeError, ValueError):
            continue
        result[article_id] = Article(
            article_id,
            code,
            clean_name(row.get("prod_name") or ""),
            (row.get("detail_desc") or "").strip(),
            category,
            color_vi(row.get("colour_group_name") or ""),
        )
    return result


@dataclass
class Sales:
    """Lượt mua theo màu và giá bán theo sản phẩm trong cửa sổ thời gian."""

    by_article: Counter
    prices: dict[int, array]


def count_sales(rows, articles: dict[int, Article], window_days: int | None = WINDOW_DAYS) -> Sales:
    """Đếm lượt mua từng màu và gom giá bán từng sản phẩm trong `window_days` ngày cuối.

    Dữ liệu sắp theo ngày tăng dần, nhưng không dựa vào đó: lấy ngày cuối sau khi đọc hết, nên
    giữ tạm cả lượt mua cũ hơn theo ngày rồi lọc.
    """
    by_day: dict[str, Counter] = defaultdict(Counter)
    price_by_day: dict[str, dict[int, array]] = defaultdict(lambda: defaultdict(lambda: array("d")))
    for row in rows:
        try:
            article_id = int(row["article_id"])
            price = float(row["price"])
        except (KeyError, TypeError, ValueError):
            continue
        article = articles.get(article_id)
        if article is None or price <= 0:
            continue
        day = row.get("t_dat") or ""
        by_day[day][article_id] += 1
        price_by_day[day][article.product_code].append(price)
    if not by_day:
        return Sales(Counter(), {})
    last = date.fromisoformat(max(by_day))
    start = "" if window_days is None else (last - timedelta(days=window_days - 1)).isoformat()
    sales = Sales(Counter(), defaultdict(lambda: array("d")))
    for day, counts in by_day.items():
        if day >= start:
            sales.by_article.update(counts)
            for code, prices in price_by_day[day].items():
                sales.prices[code].extend(prices)
    return sales


def price_vnd(prices) -> int:
    """Trung vị giá bán nhân PRICE_VND, làm tròn nghìn đồng, không dưới MIN_PRICE_VND."""
    value = round(statistics.median(prices) * PRICE_VND / 1000) * 1000
    return max(MIN_PRICE_VND, value)


def stock_of(article_id: int, size: str | None) -> int:
    """Tồn kho giả 0..MAX_STOCK, cố định theo mã màu và cỡ (cùng cách với bộ mẫu Tiki)."""
    digest = hashlib.sha256(f"HM{article_id}/{size or ''}".encode()).digest()
    return int.from_bytes(digest[:4], "big") % (MAX_STOCK + 1)


def sizes_of(category: str) -> tuple[str, ...]:
    """Các cỡ của danh mục: cỡ giày, cỡ quần áo S–XL; rỗng nếu không có cỡ."""
    if category.startswith(CLOTHING_CATEGORIES):
        return CLOTHING_SIZES
    if not category.startswith(SHOE_CATEGORIES):
        return ()
    return MEN_SIZES if category.endswith(" nam") else WOMEN_SIZES


def to_product(colors: list[Article], sold: int, price: int) -> dict:
    """1 sản phẩm của tệp mẫu từ các màu (đã sắp bán nhiều trước) của 1 product_code."""
    first = colors[0]
    sizes = sizes_of(first.category)
    if not sizes and len(colors) == 1:
        # 1 màu, không cỡ: sản phẩm không phân loại, đúng 1 biến thể (như admin tự nhập, BR-05).
        return {
            "hmProductCode": first.product_code,
            "hmQuantitySold": sold,
            "category": first.category,
            "brand": BRAND,
            "name": first.name,
            "description": clean_description(first.description),
            "variationName1": None,
            "variationName2": None,
            "variants": [
                {
                    "option1Value": None,
                    "option2Value": None,
                    "price": price,
                    "stock": stock_of(first.article_id, None),
                    "skuCode": f"HM{first.article_id}",
                }
            ],
        }
    variants = []
    for article in colors:
        for size in sizes or (None,):
            sku = f"HM{article.article_id}" + (f"-{size}" if size else "")
            variants.append(
                {
                    "option1Value": article.color,
                    "option2Value": size,
                    "price": price,
                    "stock": stock_of(article.article_id, size),
                    "skuCode": sku,
                }
            )
    return {
        "hmProductCode": first.product_code,
        "hmQuantitySold": sold,
        "category": first.category,
        "brand": BRAND,
        "name": first.name,
        "description": clean_description(first.description),
        "variationName1": COLOR_TIER,
        "variationName2": SIZE_TIER if sizes else None,
        "variants": variants,
    }


def select(
    articles: dict[int, Article], sales: Sales, per_category: int | None = PER_CATEGORY
) -> list[dict]:
    """PER_CATEGORY sản phẩm mua nhiều nhất của mỗi danh mục, theo thứ tự tên danh mục rồi lượt
    mua giảm dần (cùng lượt mua thì mã nhỏ trước)."""
    colors_by_code: dict[int, list[Article]] = defaultdict(list)
    for article_id, count in sales.by_article.items():
        if count > 0:
            colors_by_code[articles[article_id].product_code].append(articles[article_id])
    by_category: dict[str, list[tuple[int, int]]] = defaultdict(list)
    for code, colors in colors_by_code.items():
        sold = sum(sales.by_article[a.article_id] for a in colors)
        by_category[colors[0].category].append((sold, code))
    products = []
    for category in sorted(by_category):
        ranked = sorted(by_category[category], key=lambda item: (-item[0], item[1]))
        for sold, code in ranked[:per_category]:
            colors = sorted(
                colors_by_code[code], key=lambda a: (-sales.by_article[a.article_id], a.article_id)
            )
            unique, seen = [], set()
            for article in colors:
                if article.color not in seen:
                    seen.add(article.color)
                    unique.append(article)
            products.append(to_product(unique[:MAX_COLORS], sold, price_vnd(sales.prices[code])))
    return products


def attach_images(products: list[dict], image_dir: Path = IMAGE_DIR) -> int:
    """Ghi imageUrls (sau description) cho sản phẩm có ảnh trong image_dir: ảnh của màu đầu tiên
    (bán nhiều nhất) có ảnh. Cùng quy tắc với data/hm/anh_hm.py, để dựng lại danh mục không làm
    mất ảnh. Trả về số sản phẩm có ảnh."""
    count = 0
    for i, product in enumerate(products):
        url = None
        for variant in product["variants"]:
            article = variant["skuCode"].removeprefix("HM").split("-")[0].zfill(10)
            if (image_dir / f"{article}.webp").is_file():
                url = f"{IMAGE_URL_PREFIX}{article}.webp"
                break
        rebuilt = {}
        for key, value in product.items():
            if key != "imageUrls":
                rebuilt[key] = value
            if key == "description" and url:
                rebuilt["imageUrls"] = [url]
        products[i] = rebuilt
        count += url is not None
    return count


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--raw", type=Path, default=RAW_DIR, help="thư mục tệp H&M đã tải")
    parser.add_argument("--per-category", type=int, default=PER_CATEGORY, help="mặc định: hết")
    parser.add_argument("--window-days", type=int, default=WINDOW_DAYS, help="mặc định: hết")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None, out: Path = OUT_FILE, image_dir: Path = IMAGE_DIR) -> int:
    """Tệp ghi ra cố định trong repo (không nhận từ dòng lệnh); `out`, `image_dir` chỉ để kiểm
    thử."""
    args = parse_args(sys.argv[1:] if argv is None else argv)
    with open_csv(args.raw, "articles") as rows:
        articles = load_articles(rows)
    with open_csv(args.raw, "transactions_train") as rows:
        sales = count_sales(rows, articles, args.window_days)
    products = select(articles, sales, args.per_category)
    with_images = attach_images(products, image_dir)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps({"source": SOURCE, "products": products}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    per_category = Counter(p["category"] for p in products)
    print(
        f"Đã ghi {len(products)} sản phẩm ({with_images} có ảnh thật), "
        f"{len(per_category)} danh mục vào {out}"
    )
    for category, count in sorted(per_category.items()):
        print(f"  {count:3d}  {category}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
