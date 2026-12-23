# Plan: làm lại giao diện trang chủ theo ảnh mẫu

Phần A mô tả bằng lời từng khối từ trên xuống để bạn vẽ thử. Phần B là các bước code, chỉ làm sau khi bạn chốt bản vẽ. Chỗ khác ảnh mẫu được ghi **[Khác mẫu]** kèm lý do.

> **Đã làm xong ngày 23/12/2026**, dùng các phương án đề xuất ở Phần C. Khác plan: ô mở đầu đặt 1 bộ đồ
> từ sản phẩm đang bán thay người mẫu (kho ảnh CC0 không có ảnh phù hợp); hộp quà vẽ bằng SVG; chưa có
> 4 nút mạng xã hội vì cửa hàng chưa có trang thật.

## A. Mô tả để vẽ

### 0. Khung chung
- Khung vẽ desktop rộng 1440px, nội dung nằm giữa rộng khoảng 1200px. Nền trang trắng ngả tím rất nhạt.
- Màu: tím chàm đậm (nút chính, hero), tím nhạt (nút phụ, khối phụ), tím than gần đen (chữ, chân trang), hồng đỏ chỉ cho nhãn nhỏ cần nổi.
- Chữ: tiêu đề Plus Jakarta Sans rất đậm, nội dung Be Vietnam Pro (2 phông đang dùng).
- Khối lớn bo góc khoảng 20px, thẻ khoảng 14px, nút bo tròn. Bóng đổ rất nhạt. Các khối cách nhau 40–48px, thẻ cách nhau 16px.
- Tiêu đề mỗi khối: chữ đậm bên trái, "Xem tất cả →" màu tím bên phải.

### 1. Dải thông báo (cao khoảng 36px, hết chiều ngang)
- Nền chuyển màu từ tím than sang tím. Bên trái: biểu tượng hộp quà và "Miễn phí vận chuyển cho đơn từ 500.000đ". Bên phải: nút ✕ để ẩn dải.
- **[Khác mẫu]** 500.000đ thay cho 800.000đ, vì hệ thống đang tính phí theo mức 500.000đ (BR-35).

### 2. Header (nền trắng, dính trên đầu khi cuộn)
- Hàng 1, trái: logo túi mua sắm tím và chữ "Fashion Shop".
- Hàng 1, giữa: ô tìm kiếm dài bo tròn, nền tím rất nhạt, chữ mờ "Tìm kiếm sản phẩm...", **một** kính lúp bên phải (mẫu có 2 cái, thừa).
- Hàng 1, phải khi chưa đăng nhập: hình người với "Đăng nhập" và "Đăng ký", giỏ hàng có số lượng.
- Hàng 1, phải khi là khách hàng: hình người với "Xin chào, Tên" và mũi tên; Yêu thích (trái tim); Đơn hàng (hóa đơn); Giỏ hàng.
- Bấm vào tên thì mở bảng nhỏ: Hồ sơ, Ưu đãi, Sổ địa chỉ, Đăng xuất. Quản trị viên thấy "Quản trị" thay cho Yêu thích, Đơn hàng, Giỏ hàng.
- Hàng 2, menu danh mục: ☰ Tất cả sản phẩm, Áo, Quần, Váy & đầm, Giày, Dép & sandal, Túi & ví, Balo & vali, Phụ kiện. Các nhóm có mũi tên xuống, rê chuột thì mở bảng danh mục con màu trắng.
- **[Khác mẫu]** Cửa hàng còn nhóm "Đồ lót, đồ bơi, đồ ngủ" và liên kết "Khảo sát sở thích". Nhóm này nằm trong nút "Thêm"; liên kết khảo sát luôn hiện ở cuối hàng 2.

### 3. Hero (cao khoảng 430px, 2 cột)
- **Ô lớn bên trái, khoảng 73% bề ngang**, nền tím đậm có mảng cong tím nhạt phía sau người mẫu.
  - Nửa trái, từ trên xuống: nhãn viên thuốc "NEW COLLECTION"; tiêu đề trắng rất lớn 2 dòng "Mặc đẹp / mỗi ngày."; 2 dòng mô tả "Thời trang hiện đại, phong cách hơn, tự tin hơn cùng Fashion Shop."; nút trắng "Khám phá ngay →".
  - Nửa phải: người mẫu đã tách nền, cắt ngang hông, chạm đáy ô; vài nét vẽ tay trắng ở góc trên.
  - Góc dưới trái: 3 chấm chuyển slide. Chỉ vẽ chấm nếu bạn vẽ đủ 3 slide; mình đề xuất làm 1 slide và bỏ chấm.
- **2 ô nhỏ xếp chồng bên phải, khoảng 27%**, mỗi ô có chữ bên trái, ảnh sản phẩm bên phải, nút tròn trắng có mũi tên.
  - Ô trên nền tím nhạt, ảnh balo: "Balo & vali", chữ lớn "Dưới 500K", dòng nhỏ "Gọn nhẹ mỗi ngày".
  - Ô dưới nền be, ảnh áo khoác: "Bộ sưu tập", chữ lớn "Thu Đông", dòng nhỏ "Ấm áp & thời thượng".
  - **[Khác mẫu]** Bỏ "Ưu đãi lên đến 50%", vì hệ thống không có giá khuyến mãi.

### 4. Dải nhắc riêng (chỉ hiện khi có, cao khoảng 64px)
- Thanh mỏng nền nhạt: biểu tượng, "Bạn có 2 mã giảm giá được tặng riêng", "Xem ưu đãi →". Dải nhắc đánh giá sản phẩm đã nhận dùng cùng kiểu.

### 5. Khám phá danh mục
- Tiêu đề và "Xem tất cả →". Một hàng 7 thẻ **bằng nhau**: Áo, Quần, Váy & đầm, Giày, Túi & ví, Balo & vali, Phụ kiện.
- Mỗi thẻ: phần trên là ảnh 1 sản phẩm trên nền xám tím nhạt, phần dưới nền trắng có tên nhóm căn giữa. Rê chuột thì thẻ nhấc nhẹ.

### 6. Gợi ý cho bạn **[Thêm so với mẫu]**
- Đây là phần học máy, điểm chính của đề tài, nên phải giữ. Khối nền tím nhạt bo góc lớn.
- Tiêu đề "Gợi ý cho bạn", dòng nhỏ "Dựa trên sản phẩm bạn đã xem, đã mua...", bên phải là "Làm lại khảo sát".
- Một hàng 5 thẻ sản phẩm như Mục 7, thêm 1 dòng lý do gợi ý và nhãn "Mới" nếu có.
- Phía trên có thể có hàng "Vì bạn vừa xem [tên sản phẩm]" với ảnh nhỏ của sản phẩm đó. Khách chưa đăng nhập và chưa làm khảo sát thì ẩn cả khối.

### 7. Sản phẩm nổi bật
- Cùng hàng với tiêu đề là 3 tab viên thuốc: "Bán chạy" (đang chọn, nền tím chữ trắng), "Hàng mới về", "Dưới 300K" (nền trắng viền nhạt). Bên phải là "Xem tất cả →".
- Một hàng 5 thẻ trắng. Mỗi thẻ từ trên xuống: ảnh trên nền xám nhạt, nút tròn trái tim ở góc phải ảnh; tên tối đa 2 dòng; giá đậm; dòng nhỏ sao và số đã bán; nút tím nhạt hết bề ngang "Thêm vào giỏ" có hình xe đẩy.
- Bấm "Thêm vào giỏ" thì mở hộp nhỏ chọn màu, cỡ, số lượng, vì sản phẩm có nhiều biến thể. **Bạn vẽ thêm hộp này.** Hết hàng thì nút xám "Hết hàng".
- **[Khác mẫu]** Bỏ giá gạch, nhãn "-26%" và tab "Đang giảm giá", vì CSDL chỉ có 1 giá bán.

### 8. Banner và cam kết (cao khoảng 140px, 2 khối cạnh nhau)
- Khối trái, khoảng 52%, nền tím có hộp quà trắng nơ be bên phải: nhãn "DÀNH RIÊNG CHO BẠN", chữ lớn "Tìm đúng gu của bạn", dòng nhỏ "Trả lời vài câu để nhận gợi ý", bấm vào sang trang khảo sát.
- Khối phải, khoảng 48%, nền tím nhạt, 3 cột cách nhau bằng vạch dọc. Mỗi cột: biểu tượng trong vòng tròn, dòng đậm, dòng nhỏ.
  - "Giao toàn quốc / Đồng giá 30.000đ"; "Miễn phí giao hàng / Đơn từ 500.000đ"; "Thanh toán linh hoạt / COD hoặc VNPay".
- **[Khác mẫu]** Bỏ "Giảm thêm 20%" (chưa có mã công khai nào như vậy) và "Đổi trả trong 7 ngày" (chưa có chức năng đổi trả).

### 9. Bộ sưu tập dành cho bạn
- Ô lớn bên trái, khoảng 52%, cao khoảng 240px, ảnh người mẫu áo khoác nền xám ấm: "Thu Đông 2026", "Thanh lịch & ấm áp hơn", nút tím than "Khám phá bộ sưu tập →".
- 3 thẻ ảnh dọc bên phải, dải mờ ở đáy ghi "Phong cách nữ tính", "Phong cách nam tính", "Phụ kiện thời trang".
- Chưa có dữ liệu bộ sưu tập, nên mỗi ô dẫn tới danh sách theo danh mục (áo khoác nữ, áo khoác nam, túi xách nữ).

### 10. Cách gợi ý hoạt động (giữ, thu gọn)
- Một hàng 3 bước đánh số 01, 02, 03, mỗi bước 1 tiêu đề và 1 câu. Muốn trang ngắn hơn thì có thể bỏ khối này.

### 11. Footer (nền tím than, mảng cong tím ở góc phải dưới)
- Cột 1: logo trắng, "Thời trang cho mọi phong cách", 4 nút tròn Facebook, YouTube, Instagram, TikTok (chỉ giữ nếu có trang thật).
- Cột 2 "Mua sắm": Xem mọi sản phẩm, Hàng mới về, Làm khảo sát sở thích.
- Cột 3 "Giao hàng và thanh toán": Miễn phí giao hàng từ 500.000đ, Trả tiền khi nhận hàng hoặc qua VNPay.
- Cột 4 "Dự án": Đồ án môn Các công nghệ phần mềm mới, HCMUTE 2026, Kiểm tra kết nối backend.
- Vạch ngang mảnh, bên dưới là "© 2026 Fashion Shop".
- **[Khác mẫu]** Bỏ ô đăng ký nhận tin và các liên kết chính sách, FAQ, vì chưa có chức năng và trang tương ứng.

### 12. Bản điện thoại (rộng 390px, nên vẽ thêm)
- Header: ☰, logo, giỏ hàng; ô tìm kiếm xuống hàng riêng; menu danh mục vào ngăn kéo bên trái.
- Hero: chữ trên, người mẫu dưới; 2 ô nhỏ nằm cạnh nhau bên dưới. Danh mục vuốt ngang. Sản phẩm 2 cột. Banner, cam kết và footer xếp dọc.

### Ảnh cần chuẩn bị
- 2 ảnh người mẫu (hero đã tách nền, Thu Đông), 3 ảnh dọc cho bộ sưu tập, 1 hình hộp quà. Dùng ảnh có giấy phép rõ ràng. Ảnh danh mục và sản phẩm lấy từ ảnh đang có trong `public/anh-hm/`.

## B. Các bước code sau khi chốt bản vẽ (xong mỗi bước thì dừng, báo cáo)
1. **Nền tảng:** đổi biến màu, bo góc trong `index.css`; thêm biểu tượng vào `Icon.jsx`. Trang khác và trang quản trị đổi màu theo, bố cục giữ nguyên.
2. **Header và footer:** sửa `Layout.jsx`, `CategoryMenu.jsx`; thêm bảng tài khoản và nút ẩn dải thông báo.
3. **Thẻ sản phẩm:** `ProductCard.jsx` đang là 1 liên kết bọc cả thẻ, phải tách ra để đặt được nút tim và nút giỏ; thêm hộp chọn biến thể. Giữ `RecommendationGrid` để vẫn ghi lượt hiện, lượt bấm.
4. **API lọc theo nhóm:** `/api/products` chỉ lọc được 1 danh mục, trong khi thẻ "Áo" gồm nhiều danh mục. Cho nhận nhiều `categoryId`, sửa bộ lọc trang danh sách, thêm test.
5. **Trang chủ:** viết lại `HomePage.jsx` theo Mục 3–10, làm bản điện thoại.
6. **Kiểm tra:** sửa test `HomePage`, `Layout`, `ProductCard` và E2E đăng nhập/đăng xuất; chạy ESLint, Prettier, Vitest, Playwright; so ảnh chụp với bản vẽ ở 1440px và 390px; cập nhật `docs/he-thong-giao-dien.md`.

## C. Cần bạn chốt
1. **Giá khuyến mãi:** plan này bỏ giá gạch và nhãn %. Muốn giống hẳn mẫu thì phải thêm giá gốc vào CSDL, API, trang quản trị và đặc tả; đó là một phần việc riêng.
2. **Hero:** 1 slide tĩnh (đề xuất) hay 3 slide tự chuyển?
3. **Khối "Cách gợi ý hoạt động":** giữ bản thu gọn (đề xuất) hay bỏ?
