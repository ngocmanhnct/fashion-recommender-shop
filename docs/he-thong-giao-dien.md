# Hệ thống giao diện

Giao diện frontend không dùng thư viện UI. Toàn bộ màu, chữ, bo góc, đổ bóng, tốc độ chuyển động
khai bằng biến CSS (design token) ở `:root` đầu `frontend/src/index.css`. Đổi giao diện là đổi
biến, không sửa từng quy tắc.

Hướng thiết kế: **Bento** (Mạnh chọn ngày 10/12/2026 trong 3 hướng mẫu, thay hướng "thanh lịch xanh
rêu" của 31/10). Nền xám lạnh, nội dung đặt trong các khối trắng bo góc lớn xếp như hộp bento,
tiêu đề chữ không chân đậm. Màu theo quy tắc "1 màu chính, 1 màu nhấn": chàm cho mọi thao tác và
cho khối gợi ý học máy, san hô chỉ dành cho thứ cần nổi (nhãn "Mới", số trên giỏ hàng, ưu đãi, số
thứ tự); còn lại là trắng, xám và chữ mực.

## Màu

| Biến | Giá trị | Dùng cho |
| --- | --- | --- |
| `--bg` | `#f3f3f7` | Nền trang (xám lạnh) |
| `--surface` | `#ffffff` | Khối, thẻ, bảng, ô nhập |
| `--surface-muted` | `#eeeef4` | Nền ảnh sản phẩm, tiêu đề bảng |
| `--text` | `#17172b` | Chữ chính (mực tím than), cũng là màu giá tiền (`--price`) |
| `--muted` | `#5c5c72` | Chữ phụ |
| `--border` | `#e2e2eb` | Viền |
| `--primary` | `#4338ca` | Nút chính, liên kết, ô mở đầu trang chủ (chàm) |
| `--primary-hover` | `#3730a3` | Nút chính khi rê chuột |
| `--primary-soft` | `#e7e9ff` | Nền khối gợi ý riêng (`.personal-block`), mục menu đang chọn, lý do gợi ý |
| `--accent` | `#f25f3a` | Điểm nhấn san hô: nhãn "Mới", số trên giỏ hàng, số bước; chữ trên nền này luôn là `--text` (trắng chỉ đạt 3:1) |
| `--accent-soft`, `--accent-text` | `#fff0eb`, `#c2410c` | Nền dải ưu đãi, liên kết "Khảo sát sở thích"; chữ nhỏ màu san hô (đạt 4,5:1) |
| `--star` | `#f59e0b` | Sao đánh giá |
| `--deep` | `#1e1b4b` | Dải trên cùng, khối "Cách gợi ý hoạt động", chân trang, menu quản trị (chàm đậm) |
| `--on-deep`, `--on-deep-muted` | `#eef0ff`, `#b4b6e4` | Chữ trên nền chàm đậm |
| `--danger`, `--success-*`, `--error-*`, `--warning-*` | | Thông báo lỗi, thành công, cảnh báo |

## Chữ

- Tiêu đề (`h1`–`h3`, logo): **Plus Jakarta Sans** 600/700/800 (`--font-heading`, đậm 800,
  giãn chữ âm nhẹ), có dấu tiếng Việt.
- Nội dung: **Be Vietnam Pro** 400/500/600 (`--font-body`), phông làm riêng cho tiếng Việt.
- Cả 2 tự lưu trữ qua gói `@fontsource/plus-jakarta-sans`, `@fontsource/be-vietnam-pro` (import
  trong `main.jsx`), không gọi Google Fonts.
- Cỡ chữ nền 15px, dòng 1.6. Nhãn nhỏ phía trên tiêu đề dùng lớp `.eyebrow` (chữ hoa, giãn chữ,
  màu chàm).

## Bo góc, đổ bóng

`--radius` 22px (thẻ, khối), `--radius-lg` 32px (khối lớn: ô mở đầu, khối gợi ý, chân trang),
`--radius-sm` 12px (ô nhập), `--radius-pill` (nút, nhãn, mục menu). Thẻ không viền, chỉ đổ bóng
nhạt: `--shadow-soft` cho khối đứng yên, `--shadow-card` cho thẻ khi rê chuột.

## Bố cục

- **Thanh trên cùng** (`components/Layout.jsx`, dính trên đầu khi cuộn): dải chàm đậm (miễn phí giao
  hàng từ 500.000 ₫, lời chào, sổ địa chỉ, đăng xuất), thanh chính (logo, ô tìm, lối tắt Yêu
  thích, Đơn hàng, Giỏ hàng hoặc Quản trị, Đăng nhập), hàng menu danh mục.
- **Menu danh mục** (`components/CategoryMenu.jsx`): danh mục gom thành 5 nhóm theo từ đầu tên
  (`services/categoryGroups.js`: Giày, Dép & sandal, Túi & ví, Balo & vali, Phụ kiện). Rê chuột
  hoặc bấm nhóm để mở bảng danh mục con; Esc, bấm ra ngoài, chuyển trang thì đóng. Thêm danh mục có
  từ đầu mới thì thêm vào `CATEGORY_GROUPS`, không thì vào nhóm Phụ kiện.
- **Màn hình dưới 960px**: menu danh mục và lối tắt tài khoản thu vào ngăn kéo trượt từ trái, mở
  bằng nút ☰; ô tìm xuống dòng riêng; chỉ còn biểu tượng giỏ hàng.
- **Chân trang**: chàm đậm, bo 2 góc trên, 4 cột (giới thiệu, mua sắm, giao hàng và thanh toán, dự án). Tên liên
  kết ở đây cố ý khác các liên kết trên thanh trên cùng để test E2E tìm theo tên không bị trùng.
- **Trang chủ**: phần mở đầu dạng bento (ô chàm lớn chứa lời giới thiệu, 3 ô sản phẩm bán chạy nhất,
  ô thứ nhất cao gấp đôi), dải ưu đãi, khối "Vì bạn vừa xem" và "Gợi ý cho bạn" trên nền chàm nhạt
  (`.personal-block`, để phần học máy nổi nhất trang), thẻ nhóm danh mục, sản phẩm bán chạy, 3 bước
  giải thích cách gợi ý hoạt động trên nền chàm đậm (`#cach-goi-y`).
- **Danh sách sản phẩm, chi tiết, giỏ hàng**: bảng lọc, ảnh sản phẩm và khối tạm tính đứng yên khi
  cuộn trên màn hình rộng (`position: sticky`, cách đầu trang `--header-height`).
- **Quản trị** (`components/AdminLayout.jsx`, danh sách mục ở `services/adminMenu.js`): menu bên
  trái nền chàm đậm, mỗi nhóm (Cửa hàng, Bán hàng, Khách hàng) là 1 khối có viền, tiêu đề san hô;
  mỗi mục có biểu tượng và 1 dòng mô tả, tên mục không trùng tên nhóm. Trên nội dung có dòng vị
  trí "nhóm › mục". Màn hình dưới 720px: menu nằm trên nội dung, ẩn dòng mô tả.

## Chuyển động

| Hiệu ứng | Ở đâu |
| --- | --- |
| Nội dung trang hiện dần, trượt nhẹ lên khi chuyển trang | `.page-transition` trong `Layout` (theo đường dẫn); trang quản trị chỉ làm cho phần nội dung, menu đứng yên |
| Gợn sóng tại điểm bấm | `hooks/usePressRipple.js`: 1 bộ lắng nghe chung cho `.btn`, `.chip`, `.icon-link`, `.product-card`, `.category-menu-link` |
| Nút lún nhẹ khi bấm, mũi tên trong nút chính nhích sang phải khi rê chuột | `.btn:active`, `.btn-primary .icon` |
| Thẻ sản phẩm nhấc lên, ảnh phóng nhẹ khi rê chuột; thẻ trong lưới hiện lần lượt | `.product-card`, `.product-grid > li` |
| Khối trang chủ hiện dần khi cuộn tới | `components/Reveal.jsx` (IntersectionObserver; không có thì hiện ngay) |
| Bảng danh mục trượt xuống, mục menu hiện nền viên thuốc chàm nhạt | `.category-panel`, `.category-menu-link` |
| Số trên giỏ hàng nảy lên khi thêm hàng, trái tim "Yêu thích" đập 1 nhịp | `.cart-badge` (vẽ lại theo `key`), `.wishlist-btn.is-liked` |

Người dùng bật "giảm chuyển động" trong hệ điều hành (`prefers-reduced-motion`) thì mọi hiệu ứng
tắt, khối hiện dần hiện ngay, không vẽ gợn sóng.

## Biểu tượng

`components/Icon.jsx`: vài biểu tượng nét mảnh vẽ bằng SVG (giỏ, tim, hóa đơn, người, menu, đóng,
mũi tên, mũi tên xuống). Biểu tượng luôn đi kèm chữ (hiện, hoặc ẩn cho trình đọc màn hình trên màn
hình hẹp), nên tự nó `aria-hidden`.

## Khi thêm giao diện mới

- Dùng biến, không viết mã màu trực tiếp.
- Nút: `.btn` + `.btn-primary` (thao tác chính, 1 nút mỗi khối), `.btn-ghost` (phụ),
  `.btn-danger` (xóa, hủy); `.btn-lg` cho nút lớn ở trang chủ.
- Khối có tiêu đề: `.product-section` + `.section-header` (tiêu đề bên trái, liên kết "Xem tất cả"
  bên phải).
- Hiệu ứng mới đặt trong mục "Hiệu ứng" cuối `index.css` và phải tắt được bằng
  `prefers-reduced-motion`.
