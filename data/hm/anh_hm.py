# /// script
# requires-python = ">=3.12"
# dependencies = ["pillow>=11"]
# ///
"""Gắn ảnh thật của H&M cho các sản phẩm trong danh mục mẫu (hm-catalog.json).

Ảnh lấy từ thư mục `images/` của cuộc thi H&M trên Kaggle (cùng luật 7A/7B với phần còn lại của
bộ dữ liệu, xem README.md cùng thư mục). Mỗi sản phẩm chỉ lấy 1 ảnh: ảnh của màu bán nhiều nhất
(biến thể đầu tiên trong tệp JSON); màu đó không có ảnh thì thử màu kế tiếp.

Chạy ở gốc repo (uv tự cài Pillow vào môi trường tạm, không đụng ml-service):

    uv run data/hm/anh_hm.py download   # tải ảnh gốc từ Kaggle vào data/hm/raw/images/
    uv run data/hm/anh_hm.py build      # thu nhỏ vào frontend/public/anh-hm/, ghi imageUrls
    uv run data/hm/anh_hm.py attach     # chỉ ghi lại imageUrls theo ảnh đang có trong anh-hm

Các tùy chọn --catalog, --raw, --out (đặt trước tên lệnh) đổi tệp danh mục, thư mục ảnh gốc, thư
mục ảnh thu nhỏ, vd để tải và thu nhỏ trên 1 máy rồi chép kết quả sang repo.

`download` cần khóa API Kaggle của tài khoản đã đồng ý luật cuộc thi: tệp ~/.kaggle/kaggle.json
(Kaggle → Settings → API → Create Legacy API Key), hoặc biến môi trường KAGGLE_API_TOKEN /
tệp ~/.kaggle/access_token (khóa kiểu mới). Chỉ tải từng ảnh cần dùng (khoảng 4.200 ảnh, vài trăm
MB), không tải cả thư mục images (khoảng 30 GB). Ảnh đã tải thì bỏ qua, nên chạy lại được khi
đứt mạng; mã không có ảnh ghi vào data/hm/raw/images/_khong-co.txt để lần sau không hỏi lại.

`build` thu mỗi ảnh vào khung vuông 480 × 480 (giữ nguyên tỷ lệ, phần thừa kéo dài từ mép ảnh cho
liền nền, vì thẻ sản phẩm trên web là ô vuông), lưu WebP không kèm EXIF vào
frontend/public/anh-hm/<article_id>.webp, rồi ghi `imageUrls` (vd ["/anh-hm/0682238003.webp"])
vào hm-catalog.json. Thư mục anh-hm được dựng lại toàn bộ mỗi lần chạy: đừng sửa tay ở đó.
build_hm_catalog.py (ml-service) cũng tự ghi lại `imageUrls` theo ảnh có trong anh-hm, nên dựng
lại danh mục không làm mất ảnh. Backend gắn ảnh vào sản phẩm đã nạp từ trước lúc khởi động
(CatalogSeedService.attachMissingImages), không cần xóa CSDL.
"""

import argparse
import base64
import json
import os
import shutil
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
CATALOG = REPO_ROOT / "backend" / "src" / "main" / "resources" / "seed" / "hm-catalog.json"
RAW_DIR = REPO_ROOT / "data" / "hm" / "raw" / "images"
OUT_DIR = REPO_ROOT / "frontend" / "public" / "anh-hm"
URL_PREFIX = "/anh-hm/"
MISSING_FILE = "_khong-co.txt"
COMPETITION = "h-and-m-personalized-fashion-recommendations"
API = "https://api.kaggle.com/v1/competitions.CompetitionApiService/DownloadDataFile"
SIZE = 480
QUALITY = 78
WORKERS = 2
ATTEMPTS = 50


def article_ids(product: dict) -> list[str]:
    """Mã article (10 chữ số, có số 0 đầu như tên ảnh Kaggle) của các màu, theo thứ tự biến thể."""
    ids: list[str] = []
    for variant in product["variants"]:
        sku = variant["skuCode"] or ""
        digits = sku.removeprefix("HM").split("-")[0]
        if digits.isdigit():
            article = digits.zfill(10)
            if article not in ids:
                ids.append(article)
    return ids


def load_catalog(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def save_catalog(path: Path, catalog: dict) -> None:
    path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def auth_header() -> str:
    token = os.environ.get("KAGGLE_API_TOKEN")
    kaggle_dir = Path(os.environ.get("KAGGLE_CONFIG_DIR", Path.home() / ".kaggle"))
    if not token and (kaggle_dir / "access_token").is_file():
        token = (kaggle_dir / "access_token").read_text(encoding="utf-8").strip()
    if token:
        return f"Bearer {token}"
    legacy = kaggle_dir / "kaggle.json"
    if legacy.is_file():
        cred = json.loads(legacy.read_text(encoding="utf-8"))
        raw = f"{cred['username']}:{cred['key']}".encode()
        return "Basic " + base64.b64encode(raw).decode()
    sys.exit(f"Không thấy khóa Kaggle: cần {legacy} hoặc biến KAGGLE_API_TOKEN (xem đầu tệp).")


def fetch(article: str, auth: str) -> bytes | None:
    """Tải 1 ảnh gốc; None nếu Kaggle không có ảnh cho mã này. Lỗi mạng thì thử lại 3 lần.

    Gọi API mới của Kaggle (như kagglesdk, công cụ `kaggle` từ bản 1.7): POST JSON tới
    CompetitionApiService/DownloadDataFile, Kaggle chuyển hướng sang địa chỉ tải tạm thời."""
    body = json.dumps(
        {"competitionName": COMPETITION, "fileName": f"images/{article[:3]}/{article}.jpg"}
    ).encode()
    request = urllib.request.Request(API, data=body, method="POST")
    # Khóa và kiểu nội dung chỉ gửi cho Kaggle, không gửi sang địa chỉ lưu trữ được chuyển tới.
    request.add_unredirected_header("Authorization", auth)
    request.add_unredirected_header("Content-Type", "application/json")
    request.add_header("User-Agent", "kaggle-api/v1.7.0")
    for attempt in range(ATTEMPTS):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                data = response.read()
                wait_for_quota.streak = 0
                if response.headers.get_content_type() == "application/json":
                    return None  # thông báo lỗi dạng JSON thay vì ảnh
                return data
        except urllib.error.HTTPError as ex:
            if ex.code == 404:
                return None
            if ex.code in (401, 403):
                sys.exit(f"Kaggle từ chối ({ex.code}): kiểm tra khóa và đã bấm đồng ý luật chưa.")
            if attempt == ATTEMPTS - 1:
                raise
            if ex.code == 429:
                wait_for_quota(ex)
                continue
        except (urllib.error.URLError, TimeoutError):
            if attempt == ATTEMPTS - 1:
                raise
        time.sleep(2 * (attempt + 1))
    return None


_quota_lock = threading.Lock()
_quota_until = 0.0


def wait_for_quota(ex: urllib.error.HTTPError) -> None:
    """Kaggle chỉ cho khoảng 500 lần tải rồi báo 429 một lúc. Mọi luồng cùng chờ (5 phút, mỗi lần
    bị chặn liên tiếp chờ thêm 5 phút, tối đa 30 phút) rồi thử lại, không bỏ qua sản phẩm nào."""
    global _quota_until
    with _quota_lock:
        now = time.monotonic()
        if _quota_until <= now:
            retry_after = ex.headers.get("Retry-After", "")
            wait_for_quota.streak = getattr(wait_for_quota, "streak", 0) + 1
            # Retry-After của Kaggle chỉ vài giây nhưng hạn mức không mở lại sớm như vậy, nên chờ ít
            # nhất 5 phút, tăng dần.
            backoff = min(1800, 300 * wait_for_quota.streak)
            wait = max(int(retry_after) if retry_after.isdigit() else 0, backoff)
            _quota_until = now + wait
            print(
                f"  Kaggle tạm chặn (429), chờ {wait // 60} phút ({time.strftime('%H:%M')})",
                flush=True,
            )
        remaining = _quota_until - now
    time.sleep(remaining)


def check(auth: str, products: list[dict]) -> None:
    """Thử tải ảnh đầu tiên trước khi chạy cả loạt: sai địa chỉ API hay khóa thì dừng ngay, không
    ghi nhầm hàng nghìn mã vào danh sách 'không có ảnh'."""
    for product in products[:20]:
        for article in article_ids(product):
            if fetch(article, auth) is not None:
                return
    sys.exit("20 sản phẩm đầu không tải được ảnh nào: kiểm tra địa chỉ API Kaggle, khóa, mạng.")


def download(args: argparse.Namespace) -> int:
    auth = auth_header()
    raw_dir = args.raw
    raw_dir.mkdir(parents=True, exist_ok=True)
    missing_path = raw_dir / MISSING_FILE
    missing = set(missing_path.read_text().split()) if missing_path.is_file() else set()
    products = load_catalog(args.catalog)["products"]
    check(auth, products)

    def one(product: dict) -> tuple[str | None, list[str]]:
        newly_missing = []
        for article in article_ids(product):
            target = raw_dir / f"{article}.jpg"
            if target.is_file():
                return article, newly_missing
            if article in missing:
                continue
            try:
                data = fetch(article, auth)
            except (urllib.error.URLError, TimeoutError) as ex:
                # Lỗi tạm thời (mạng, giới hạn gọi): bỏ qua sản phẩm này, chạy lại lệnh sẽ thử lại.
                print(f"  bỏ qua {article}: {ex}", flush=True)
                return None, newly_missing
            if data is None:
                newly_missing.append(article)
                continue
            target.with_suffix(".tmp").write_bytes(data)
            target.with_suffix(".tmp").replace(target)
            return article, newly_missing
        return None, newly_missing

    found = 0
    without = []
    with ThreadPoolExecutor(WORKERS) as pool:
        for done, (product, (article, newly)) in enumerate(
            zip(products, pool.map(one, products), strict=True), start=1
        ):
            missing.update(newly)
            if article:
                found += 1
            else:
                without.append(product["name"])
            if done % 200 == 0 or done == len(products):
                missing_path.write_text("\n".join(sorted(missing)) + "\n")
                print(f"  {done}/{len(products)} sản phẩm, {found} có ảnh", flush=True)
    print(f"Xong: {found}/{len(products)} sản phẩm có ảnh trong {raw_dir}")
    if without:
        print(f"{len(without)} sản phẩm không màu nào có ảnh (web hiện ảnh minh họa theo danh mục)")
    return 0


def to_square(image, size: int):
    """Thu ảnh vào khung vuông size × size, giữ tỷ lệ. Phần thừa hai bên (hoặc trên dưới) kéo dài
    từ cột (hàng) mép ảnh, nên nền ảnh H&M (nền trơn, hơi loang) liền mạch, không thấy đường nối."""
    from PIL import Image

    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    w, h = image.size
    canvas = Image.new("RGB", (size, size))
    x, y = (size - w) // 2, (size - h) // 2
    canvas.paste(image, (x, y))
    if x > 0:
        canvas.paste(image.crop((0, 0, 1, h)).resize((x, h)), (0, y))
        right = size - x - w
        canvas.paste(image.crop((w - 1, 0, w, h)).resize((right, h)), (x + w, y))
    if y > 0:
        canvas.paste(canvas.crop((0, y, size, y + 1)).resize((size, y)), (0, 0))
        bottom = size - y - h
        canvas.paste(canvas.crop((0, y + h - 1, size, y + h)).resize((size, bottom)), (0, y + h))
    return canvas


def build(args: argparse.Namespace) -> int:
    from PIL import Image, ImageOps

    catalog = load_catalog(args.catalog)
    out_dir = args.out
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)
    total_bytes = 0
    for product in catalog["products"]:
        for article in article_ids(product):
            source = args.raw / f"{article}.jpg"
            if not source.is_file():
                continue
            with Image.open(source) as opened:
                image = ImageOps.exif_transpose(opened).convert("RGB")
            canvas = to_square(image, SIZE)
            target = out_dir / f"{article}.webp"
            canvas.save(target, "WEBP", quality=QUALITY, method=6)
            total_bytes += target.stat().st_size
            break
    print(f"{total_bytes / 1_000_000:.1f} MB ảnh trong {out_dir}")
    return attach_command(args)


def attach_command(args: argparse.Namespace) -> int:
    catalog = load_catalog(args.catalog)
    count = attach(catalog, args.out)
    save_catalog(args.catalog, catalog)
    print(
        f"{count}/{len(catalog['products'])} sản phẩm có ảnh, đã ghi imageUrls vào {args.catalog}"
    )
    return 0


def attach(catalog: dict, out_dir: Path) -> int:
    """Ghi imageUrls (đứng sau description) cho sản phẩm có ảnh trong out_dir, bỏ nếu không có.
    Cùng quy tắc với attach_images của ml-service/scripts/build_hm_catalog.py."""
    count = 0
    for i, product in enumerate(catalog["products"]):
        urls = [
            f"{URL_PREFIX}{a}.webp"
            for a in article_ids(product)
            if (out_dir / f"{a}.webp").is_file()
        ][:1]
        rebuilt = {}
        for key, value in product.items():
            if key == "imageUrls":
                continue
            rebuilt[key] = value
            if key == "description" and urls:
                rebuilt["imageUrls"] = urls
        catalog["products"][i] = rebuilt
        count += bool(urls)
    return count


NOTEBOOK_SLUG = "anh-san-pham-hm"
NOTEBOOK_SCRIPT = """# Sinh bằng data/hm/anh_hm.py notebook (repo fashion-recommender-shop). Chạy trên Kaggle:
# đọc ảnh cuộc thi đã gắn sẵn ở /kaggle/input, không tải qua API nên không bị giới hạn 429.
import json
import shutil
from pathlib import Path

from PIL import Image, ImageOps

SIZE = {size}
QUALITY = {quality}
PRODUCTS = json.loads({products!r})
# Kaggle gắn dữ liệu cuộc thi ở 1 trong 2 chỗ tùy phiên bản môi trường.
SRC = next(
    p / "images"
    for p in (Path("/kaggle/input/{competition}"), Path("/kaggle/input/competitions/{competition}"))
    if (p / "images").is_dir()
)
OUT = Path("/kaggle/working/anh-hm")
OUT.mkdir(parents=True, exist_ok=True)

{to_square}

found = 0
for articles in PRODUCTS:
    for article in articles:
        source = SRC / article[:3] / f"{{article}}.jpg"
        if source.is_file():
            with Image.open(source) as opened:
                image = ImageOps.exif_transpose(opened).convert("RGB")
            to_square(image, SIZE).save(OUT / f"{{article}}.webp", "WEBP", quality=QUALITY, method=6)
            found += 1
            break
print(f"{{found}}/{{len(PRODUCTS)}} sản phẩm có ảnh")
shutil.make_archive("/kaggle/working/anh-hm", "zip", OUT)
shutil.rmtree(OUT)
"""


def notebook(args: argparse.Namespace) -> int:
    """Ghi 1 thư mục để đẩy lên Kaggle thành notebook riêng tư (kaggle kernels push): notebook đọc
    thẳng ảnh cuộc thi trên Kaggle, thu nhỏ như `build` và trả về 1 tệp anh-hm.zip. Dùng khi API
    tải từng ảnh bị giới hạn (429); đầu ra giải nén vào --out rồi chạy `attach`."""
    import inspect

    kaggle_dir = Path(os.environ.get("KAGGLE_CONFIG_DIR", Path.home() / ".kaggle"))
    legacy = kaggle_dir / "kaggle.json"
    username = args.user or (
        json.loads(legacy.read_text(encoding="utf-8"))["username"] if legacy.is_file() else None
    )
    if not username:
        sys.exit("Cần --user <tên tài khoản Kaggle> (hoặc tệp ~/.kaggle/kaggle.json).")
    products = [article_ids(p) for p in load_catalog(args.catalog)["products"]]
    folder = args.notebook_dir
    folder.mkdir(parents=True, exist_ok=True)
    script = NOTEBOOK_SCRIPT.format(
        size=SIZE,
        quality=QUALITY,
        products=json.dumps(products, separators=(",", ":")),
        competition=COMPETITION,
        to_square=inspect.getsource(to_square),
    )
    (folder / "anh_hm_kaggle.py").write_text(script, encoding="utf-8")
    metadata = {
        "id": f"{username}/{NOTEBOOK_SLUG}",
        "title": NOTEBOOK_SLUG,
        "code_file": "anh_hm_kaggle.py",
        "language": "python",
        "kernel_type": "script",
        "is_private": True,
        "enable_gpu": False,
        "enable_internet": False,
        "competition_sources": [COMPETITION],
        "dataset_sources": [],
        "kernel_sources": [],
    }
    (folder / "kernel-metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Đã ghi notebook {username}/{NOTEBOOK_SLUG} vào {folder}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--catalog", type=Path, default=CATALOG, help="tệp hm-catalog.json")
    parser.add_argument("--raw", type=Path, default=RAW_DIR, help="thư mục ảnh gốc")
    parser.add_argument("--out", type=Path, default=OUT_DIR, help="thư mục ảnh thu nhỏ")
    sub = parser.add_subparsers(required=True)
    sub.add_parser("download", help="tải ảnh gốc từ Kaggle").set_defaults(run=download)
    sub.add_parser("build", help="thu nhỏ ảnh và ghi imageUrls").set_defaults(run=build)
    sub.add_parser("attach", help="chỉ ghi imageUrls").set_defaults(run=attach_command)
    nb = sub.add_parser("notebook", help="ghi notebook Kaggle thu nhỏ ảnh ngay trên Kaggle")
    nb.add_argument("--user", help="tên tài khoản Kaggle, mặc định đọc từ kaggle.json")
    nb.add_argument("--notebook-dir", type=Path, default=RAW_DIR.parent / "kaggle-notebook")
    nb.set_defaults(run=notebook)
    args = parser.parse_args()
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main())
