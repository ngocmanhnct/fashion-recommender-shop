# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "opencv-python-headless", "pillow"]
# ///
"""Dựng ảnh minh họa của trang chủ từ ảnh CC0 (nguồn từng ảnh ở nguon-anh.md cùng thư mục).

Chạy ở gốc repo:

    uv run data/anh-trang-chu/build.py

Tải ảnh gốc vào raw/ (không commit), ghi ảnh WebP vào frontend/public/anh-trang-chu/. Bộ đồ ở ô mở
đầu là ảnh sản phẩm đang bán (frontend/public/anh-hm/), tách khỏi nền xám (GrabCut) để đặt lên nền
tím.
"""

import urllib.request
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw"
PUBLIC = HERE.parents[1] / "frontend" / "public"
OUT = PUBLIC / "anh-trang-chu"
STOCKSNAP = "https://cdn.stocksnap.io/img-thumbs/960w/"
RAWPIXEL = (
    "https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2Nv"
    "bnRlbnQvbHIvdXB3azYxODM0NDc4LXdpa2ltZWRpYS1pbWFnZS1rb3didnA2YS5qcGc.jpg"
)
SOURCES = {
    "thu-dong": f"{STOCKSNAP}YPGOEJM7JO.jpg",
    "nu": RAWPIXEL,
    "nam": f"{STOCKSNAP}AWMCBCI13Z.jpg",
    "phu-kien": f"{STOCKSNAP}ZUHVDUIUWN.jpg",
}
# Khung cắt (trái, trên, phải, dưới) theo tỉ lệ ảnh gốc; không có thì giữ cả ảnh.
CROPS = {"nu": (0.2, 0.0, 0.75, 1.0)}
MAX_SIDE = 960
# Bộ đồ ở ô mở đầu và 2 ô nhỏ cạnh đó (balo, vest): tên ảnh → mã sản phẩm trong anh-hm/.
OUTFIT = {
    "ao": "0717490008",
    "quan": "0448509014",
    "tui": "0761713001",
    "giay": "0736489003",
    "balo": "0802373001",
    "vest": "0568601006",
}


def download(name: str) -> Path:
    """Tải ảnh gốc 1 lần, lần sau dùng lại."""
    path = RAW / f"{name}.jpg"
    if not path.exists():
        request = urllib.request.Request(
            SOURCES[name], headers={"User-Agent": "fashion-recommender-shop/1.0"}
        )
        with urllib.request.urlopen(request, timeout=60) as response:
            path.write_bytes(response.read())
    return path


# Món trắng, đen, xám phải so cả độ sáng; món có màu chỉ so sắc màu để không dính bóng đổ xám.
NEUTRAL_ITEMS = {"giay", "balo", "vest"}


def cut_out(image: Image.Image, by_color: bool) -> Image.Image:
    """Tách sản phẩm khỏi nền xám trơn: GrabCut, bỏ mảng nhỏ, làm mềm viền rồi cắt sát sản phẩm."""
    rgb = np.array(image.convert("RGB"))
    height, width = rgb.shape[:2]
    # Nền ước lượng từ 4 mép ảnh; điểm càng khác nền càng chắc là sản phẩm.
    space = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)[:, :, 1:] if by_color else rgb
    border = np.concatenate([space[:12], space[:, :12].transpose(1, 0, 2)], axis=1)
    distance = np.linalg.norm(space.astype(float) - np.median(border, axis=(0, 1)), axis=2)
    maybe, sure = (5, 14) if by_color else (26, 70)
    mask = np.where(
        distance > maybe, cv2.GC_PR_FGD, cv2.GC_BGD if by_color else cv2.GC_PR_BGD
    ).astype(np.uint8)
    mask[distance > sure] = cv2.GC_FGD
    mask[:12], mask[-12:], mask[:, :12], mask[:, -12:] = (cv2.GC_BGD,) * 4
    models = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(rgb[:, :, ::-1].copy(), mask, None, *models, 5, cv2.GC_INIT_WITH_MASK)
    solid = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, np.ones((5, 5)))
    # Lấp lỗ nhỏ bên trong (nhãn áo màu xám); khe hở giữa 2 ống quần thì thông ra ngoài nên vẫn giữ.
    _, holes, sizes, _ = cv2.connectedComponentsWithStats(1 - solid)
    small = sizes[:, cv2.CC_STAT_AREA] < height * width * 0.01
    solid[small[holes]] = 1
    _, labels, stats, _ = cv2.connectedComponentsWithStats(solid)
    keep = [i for i in range(1, len(stats)) if stats[i, cv2.CC_STAT_AREA] > height * width * 0.01]
    product = np.isin(labels, keep).astype(np.uint8)
    # Thu viền vào 1 điểm để không còn quầng xám.
    alpha = cv2.GaussianBlur(cv2.erode(product, np.ones((3, 3))) * 255, (3, 3), 0)
    result = Image.fromarray(np.dstack([rgb, alpha]))
    return result.crop(result.getchannel("A").getbbox())


def save(image: Image.Image, name: str) -> None:
    """Thu nhỏ và ghi 1 ảnh WebP."""
    image.thumbnail((MAX_SIDE, MAX_SIDE))
    path = OUT / f"{name}.webp"
    image.save(path, quality=82, method=6)
    print(f"{path.name}: {image.size}, {path.stat().st_size // 1024} KB")


def main() -> None:
    """Dựng lại toàn bộ ảnh."""
    RAW.mkdir(exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    for name in SOURCES:
        image = Image.open(download(name)).convert("RGB")
        if name in CROPS:
            w, h = image.size
            left, top, right, bottom = CROPS[name]
            image = image.crop((int(left * w), int(top * h), int(right * w), int(bottom * h)))
        save(image, name)
    for name, article in OUTFIT.items():
        save(
            cut_out(Image.open(PUBLIC / "anh-hm" / f"{article}.webp"), name not in NEUTRAL_ITEMS),
            f"do-{name}",
        )


if __name__ == "__main__":
    main()
