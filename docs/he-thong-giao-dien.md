# Hệ thống giao diện

Giao diện frontend không dùng thư viện UI. Toàn bộ màu, chữ, bo góc, đổ bóng, tốc độ chuyển động
khai bằng biến CSS (design token) ở `:root` đầu `frontend/src/index.css`. Đổi giao diện là đổi
biến, không sửa từng quy tắc.

Hướng thiết kế: **Tím** (23/12/2026, theo ảnh mẫu ở `docs/plan-giao-dien-trang-chu.md`, thay hướng
"Bento" ngày 10/12). Nền trắng ngả tím, khối trắng bo góc vừa, tiêu đề chữ không chân đậm. Màu theo
quy tắc "1 màu chính, 1 màu nhấn": tím chàm cho mọi thao tác và cho khối gợi ý học máy, hồng đỏ chỉ
dành cho thứ cần nổi (nhãn "Mới", số trên giỏ hàng, trái tim đang chọn, ưu đãi); còn lại là trắng,
xám tím, chữ tím than và nền be ấm cho bộ sưu tập Thu Đông.

## Màu

| Biến | Giá trị | Dùng cho |
| --- | --- | --- |
| `--bg` | `#faf9ff` | Nền trang (trắng ngả tím) |
| `--surface` | `#ffffff` | Khối, thẻ, bảng, ô nhập |
| `--surface-muted` | `#f2f0fa` | Nền ảnh sản phẩm, tiêu đề bảng, nút hết hàng |
| `--text` | `#17143a` | Chữ chính (tím than), cũng là màu giá tiền (`--price`) |
| `--muted` | `#5d5a78` | Chữ phụ |
| `--border` | `#e5e2f2` | Viền |
| `--primary` | `#4c35d0` | Nút chính, liên kết, ô mở đầu trang chủ (tím chàm) |
| `--primary-hover` | `#3c28ab` | Nút chính khi rê chuột |
| `--primary-soft` | `#ece9ff` | Khối gợi ý riêng (`.personal-block`), nút "Thêm vào giỏ", mục đang chọn, lý do gợi ý |
| `--accent`, `--on-accent` | `#e11d48`, `#ffffff` | Điểm nhấn hồng đỏ: nhãn "Mới", số trên giỏ hàng, tim đang chọn; chữ trên nền này |
| `--accent-soft`, `--accent-text` | `#fff0f3`, `#be123c` | Nền dải ưu đãi, liên kết "Khảo sát sở thích"; chữ nhỏ màu nhấn (đạt 4,5:1) |
| `--warm`, `--warm-strong` | `#f3e9dc`, `#e0c7a3` | Be ấm: ô Thu Đông, nơ hộp quà |
| `--star` | `#f59e0b` | Sao đánh giá |
| `--deep` | `#1a1446` | Đầu dải thông báo, chân trang, menu quản trị (tím than) |
| `--on-deep`, `--on-deep-muted` | `#f1efff`, `#bab4e6` | Chữ trên nền tím than |
| `--danger`, `--success-*`, `--error-*`, `--warning-*` | | Thông báo lỗi, thành công, cảnh báo |

### Giao diện tối

Khối `:root[data-theme='dark']` ngay dưới `:root` ghi đè các biến trên, không có quy tắc CSS riêng cho
từng trang. Thêm biến màu mới thì khai cả 2 khối.

| Biến | Giá trị tối | Ghi chú |
| --- | --- | --- |
| `--bg` | `#0b0a18` | Nền trang |
| `--deep`, `--header-bg`, `--field-bg`, `--block-soft` | `#121126` | Nền phụ: thanh trên cùng, chân trang, ô nhập, khối gợi ý riêng |
| `--surface` | `#211f3d` | Thẻ, khối |
| `--surface-muted` | `#29264a` | Thẻ phụ, ô tìm |
| `--primary` | `#a78bfa` | Chữ, biểu tượng, viền tím |
| `--primary-fill` | `#7045e8` | Nền tím có chữ trắng (nút chính, ô lớn) |
| `--text`, `--muted` | `#f8f7ff`, `#b7b2cc` | Chữ chính, chữ phụ |
| `--border` | `#393451` | Viền |
| `--accent`, `--on-accent` | `#e94b78`, `#1a0610` | Nhãn, số trên giỏ; chữ tối vì chữ trắng nhỏ không đủ 4,5:1 |

- Nền tím có chữ trắng luôn dùng `--primary-fill`, chữ và biểu tượng tím dùng `--primary`. Ở giao diện
  sáng 2 biến bằng nhau nên dùng nhầm chỉ lộ ra ở giao diện tối. Nút trắng trên nền tím dùng `--on-primary`.
- Công tắc `components/ThemeSwitch.jsx` nằm ngoài cùng bên phải thanh trên cùng, ở trang đăng nhập, đăng ký thì ở góc
  phải trên. Chưa bấm thì theo cài đặt của máy, bấm rồi thì nhớ trong `localStorage` (`services/theme.js`).
- `index.html` có đoạn script đặt `data-theme` trước khi trang vẽ, dùng chung khóa với `services/theme.js`.
- Ảnh H&M dính sẵn nền trắng nên vẫn là khung sáng trong thẻ tối, chỉ hạ độ sáng 10% (`--photo-filter`).

## Chữ

- Tiêu đề (`h1`–`h3`, logo): **Plus Jakarta Sans** 600/700/800 (`--font-heading`, đậm 800,
  giãn chữ âm nhẹ), có dấu tiếng Việt.
- Nội dung: **Be Vietnam Pro** 400/500/600 (`--font-body`), phông làm riêng cho tiếng Việt.
- Cả 2 tự lưu trữ qua gói `@fontsource/plus-jakarta-sans`, `@fontsource/be-vietnam-pro` (import
  trong `main.jsx`), không gọi Google Fonts.
- Cỡ chữ nền 15px, dòng 1.6. Nhãn nhỏ phía trên tiêu đề dùng lớp `.eyebrow` (chữ hoa, giãn chữ,
  màu tím).

## Bo góc, đổ bóng

`--radius` 14px (thẻ, khối), `--radius-lg` 20px (khối lớn: ô mở đầu, khối gợi ý, chân trang),
`--radius-sm` 10px (ô nhập), `--radius-pill` (nút, nhãn, mục menu). Thẻ không viền, chỉ đổ bóng
nhạt: `--shadow-soft` cho khối đứng yên, `--shadow-card` cho thẻ khi rê chuột.

## Bố cục

- **Thanh trên cùng** (`components/Layout.jsx`, dính trên đầu khi cuộn): dải thông báo miễn phí vận
  chuyển (`PromoBar.jsx`, nút ✕ ẩn trong phiên), thanh chính (logo, ô tìm, Đơn hàng, Giỏ hàng,
  "Xin chào, <tên>"; quản trị viên thấy Quản trị thay các lối tắt mua hàng, khách chưa đăng
  nhập thấy Giỏ hàng, Đăng nhập, Đăng ký). Vạch dọc `.header-divider` ngăn ô tìm, Đơn hàng, Giỏ hàng. Bấm lời chào thì mở bảng
  Hồ sơ, Yêu thích, Ưu đãi, Sổ địa chỉ, Đăng xuất (`AccountMenu.jsx`); đăng xuất thì hỏi lại trước. Từ 961 đến 1160px, khi đã đăng nhập, các
  lối tắt chỉ còn biểu tượng. Ẩn dải thông báo thì `--header-height` giảm 36px (`.is-promo-hidden`).
- **Menu danh mục** (`components/CategoryMenu.jsx`): chỉ có ở trang danh sách sản phẩm `/products`, nằm
  dưới thanh trên cùng và cuộn theo trang (không dính); danh mục gom thành 9 nhóm theo từ đầu tên
  (`services/categoryGroups.js`); nhóm đồ lót, đồ bơi, đồ ngủ nằm trong nút "Thêm",
  liên kết "Khảo sát sở thích" luôn hiện ở cuối hàng. Rê chuột hoặc bấm nhóm để mở bảng danh mục con; Esc, bấm ra ngoài, chuyển trang thì đóng.
  Thêm danh mục có từ đầu mới thì thêm vào `CATEGORY_GROUPS`, không thì vào nhóm Phụ kiện.
- **Màn hình dưới 960px**: menu danh mục và lối tắt tài khoản thu vào ngăn kéo trượt từ trái, mở
  bằng nút ☰; ô tìm xuống dòng riêng; trên thanh chỉ còn biểu tượng giỏ hàng.
- **Chân trang**: tím than, bo 2 góc trên, mảng cong tím ở góc phải, 4 cột (giới thiệu, mua sắm, giao
  hàng và thanh toán, dự án) và dòng bản quyền. Tên liên kết ở đây cố ý khác các liên kết trên thanh
  trên cùng để test E2E tìm theo tên không bị trùng.
- **Thẻ sản phẩm** (`components/ProductCard.jsx`): ảnh và chữ là 1 liên kết; nút trái tim và nút "Thêm
  vào giỏ" nằm cạnh, không lồng trong liên kết. "Thêm vào giỏ" mở hộp chọn phân loại
  (`QuickAddDialog.jsx`), với sản phẩm gợi ý thì ghi 1 lượt bấm. Quản trị viên không thấy 2 nút.
- **Trang chủ** (`pages/HomePage.jsx`): phần mở đầu (`HomeHero.jsx`: ô tím lớn có 1 bộ đồ, 2 ô nhỏ),
  dải ưu đãi, dải nhắc đánh giá, hàng 7 thẻ danh mục (mở cả nhóm: `categoryId=1,2,3`), khối "Vì bạn
  vừa xem" và "Gợi ý cho bạn" trên nền tím nhạt (`.personal-block`, phần học máy), sản phẩm nổi bật
  đổi danh sách bằng 3 nút (`FeaturedProducts.jsx`), lời mời khảo sát và 3 cam kết, bộ sưu tập (dẫn tới
  danh sách theo danh mục), 3 bước cách gợi ý hoạt động. Khối 1 hàng 5 thẻ dùng lớp `.five-up`. Ảnh ở
  `public/anh-trang-chu/`, nguồn và cách dựng ở `data/anh-trang-chu/`.
- **Khối nội dung ở mọi trang**: nền trắng, đổ bóng nhẹ `--shadow-soft`, không viền; viền mảnh chỉ dùng
  cho ô nhập, ô chọn và bảng nằm trong khối khác. Khối cần nổi nhất trang dùng `--deep-gradient` (tím than
  sang tím chàm): ô mở đầu, lời mời khảo sát, đầu thẻ khảo sát, trang 404, đầu vé ưu đãi, ô doanh thu.
- **Trang tài khoản** (`components/AccountLayout.jsx`): hồ sơ, đơn hàng, địa chỉ, yêu thích, ưu đãi dùng
  chung menu bên trái; dưới 960px menu thành 1 hàng vuốt ngang. Tên mục cố ý khác các liên kết trên thanh
  trên cùng. Quản trị viên xem hồ sơ thì không có menu này.
- **Đăng nhập, đăng ký, quên mật khẩu** (`components/AuthLayout.jsx`): trọn màn hình, không có
  đầu trang và chân trang (bấm tên cửa hàng để về trang chủ); ảnh người mẫu (`public/anh-dang-nhap/`), khẩu hiệu bên trái, thẻ form bên phải; dưới 1200px chỉ
  còn thẻ form. Ô nhập `AuthField.jsx` có biểu tượng, nhãn nằm trong ô và thu nhỏ lên trên khi có chữ, nút
  hiện mật khẩu. Giới tính là nút tròn (radio), ngày sinh gõ dạng dd/mm/yyyy (`BirthdateField.jsx`), mật khẩu sai báo
  ngay khi gõ (`services/registerForm.js`). Nút Google, Facebook, Apple (`SocialLogin.jsx`) chỉ báo chưa
  hỗ trợ vì backend chưa có. "Ghi nhớ đăng nhập"
  chọn nơi lưu token: `localStorage` hoặc `sessionStorage` (mất khi đóng tab).
- **Trạng thái trống, không tìm thấy** (`components/EmptyState.jsx`): biểu tượng trong vòng tròn tím nhạt,
  lời giải thích và 1 nút dẫn đi tiếp.
- **Danh sách sản phẩm, chi tiết, giỏ hàng**: bảng lọc, ảnh sản phẩm và khối tạm tính đứng yên khi
  cuộn trên màn hình rộng (`position: sticky`, cách đầu trang `--header-height`).
- **Quản trị** (`components/AdminLayout.jsx`, danh sách mục ở `services/adminMenu.js`): menu bên
  trái nền tím than, mỗi nhóm (Cửa hàng, Bán hàng, Khách hàng) là 1 khối có viền, tiêu đề màu nhấn;
  mỗi mục có biểu tượng và 1 dòng mô tả, tên mục không trùng tên nhóm. Trên nội dung có dòng vị
  trí "nhóm › mục". Màn hình dưới 720px: menu nằm trên nội dung, ẩn dòng mô tả.

## Chuyển động

| Hiệu ứng | Ở đâu |
| --- | --- |
| Nội dung trang hiện dần, trượt nhẹ lên khi chuyển trang | `.page-transition` trong `Layout` (theo đường dẫn); trang quản trị chỉ làm cho phần nội dung, menu đứng yên |
| Gợn sóng tại điểm bấm | `hooks/usePressRipple.js`: 1 bộ lắng nghe chung cho `.btn`, `.chip`, `.icon-link`, `.product-card-link`, `.category-menu-link` |
| Nút lún nhẹ khi bấm, mũi tên trong nút chính nhích sang phải khi rê chuột | `.btn:active`, `.btn-primary .icon` |
| Thẻ sản phẩm nhấc lên, ảnh phóng nhẹ khi rê chuột; thẻ trong lưới hiện lần lượt | `.product-card`, `.product-grid > li` |
| Khối trang chủ hiện dần khi cuộn tới | `components/Reveal.jsx` (IntersectionObserver; không có thì hiện ngay) |
| Bảng danh mục trượt xuống, mục menu hiện nền viên thuốc tím nhạt | `.category-panel`, `.category-menu-link` |
| Số trên giỏ hàng nảy lên khi thêm hàng, trái tim "Yêu thích" đập 1 nhịp | `.cart-badge` (vẽ lại theo `key`), `.wishlist-btn.is-liked` |

Người dùng bật "giảm chuyển động" trong hệ điều hành (`prefers-reduced-motion`) thì mọi hiệu ứng
tắt, khối hiện dần hiện ngay, không vẽ gợn sóng.

## Biểu tượng

`components/Icon.jsx`: các biểu tượng nét mảnh vẽ bằng SVG (danh sách ở đầu file). Biểu tượng luôn đi kèm chữ (hiện, hoặc ẩn cho trình đọc màn hình trên màn
hình hẹp), nên tự nó `aria-hidden`.

Logo trước chữ "Fashion Shop" (thanh trên cùng, chân trang) và biểu tượng trên tab trình duyệt dùng
chung ảnh `frontend/public/favicon.png`.

## Khi thêm giao diện mới

- Dùng biến, không viết mã màu trực tiếp.
- Nút: `.btn` + `.btn-primary` (thao tác chính, 1 nút mỗi khối), `.btn-ghost` (phụ),
  `.btn-danger` (xóa, hủy); `.btn-lg` cho nút lớn ở trang chủ.
- Thao tác xong thì báo bằng `useToast()` (`components/Toast.jsx`: góc phải trên, tự tắt, mỗi lúc 1 thông
  báo), không in dòng thành công trong trang; hộp thoại thì đóng luôn. Lỗi vẫn hiện cạnh chỗ thao tác
  (`.alert-error`).
- Hỏi lại trước khi xóa, hủy, đăng xuất: `useConfirm()` (`components/ConfirmDialog.jsx`), không dùng
  `window.confirm`, `alert`. Thao tác xóa, hủy, dừng thì đặt `danger: true`. Hộp thoại có nội dung khác
  thì bọc trong `components/Modal.jsx` (khóa trang phía sau, Esc, bấm nền tối để đóng).
- Khối có tiêu đề: `.product-section` + `.section-header` (tiêu đề bên trái, liên kết "Xem tất cả"
  bên phải).
- Hiệu ứng mới đặt trong mục "Hiệu ứng" cuối `index.css` và phải tắt được bằng
  `prefers-reduced-motion`.
