# Đo hiệu năng và khả năng truy cập

Hai script trong thư mục này đo các chỉ tiêu phi chức năng ở mục 3.2.3 của báo cáo (Bảng 3.9)
và KPI K8 của bản cam kết. Cả hai chỉ cần Node 22 trở lên.

| Script                    | Đo gì                                            | Lệnh                                                    |
| ------------------------- | ------------------------------------------------ | ------------------------------------------------------- |
| `tai-dong-thoi.mjs`       | P95 thời gian phản hồi khi N khách dùng cùng lúc | `node perf/tai-dong-thoi.mjs --users 50 --duration 180` |
| `lighthouse-truy-cap.mjs` | Điểm Accessibility của Lighthouse trên 6 trang   | xem đầu file (cần cài `lighthouse` tạm)                 |

`tai-dong-thoi.mjs` ở chế độ thường **đặt đơn COD thật và trừ tồn kho**: chỉ chạy trên CSDL thử.
Trên staging dùng `--read-only` (chỉ đọc, không đăng nhập), chạy bằng workflow "Đo staging"
(`.github/workflows/do-staging.yml`) từ máy chạy của GitHub qua internet.

## Kết quả đo ngày 27/12/2026 (danh mục H&M, giao diện Bento)

Đo lại vì từ lần đo 04/11 có 2 thay đổi lớn: danh mục H&M 4.212 sản phẩm (04/12, thay bộ Tiki 1.050
sản phẩm) và giao diện "Bento" (10/12). Cùng cách đo, cùng giới hạn 2 vCPU như lần 04/11 bên dưới;
CSDL gồm 4.212 sản phẩm và dữ liệu mô phỏng seed 2026.

### Tải 50 khách đồng thời

`node perf/tai-dong-thoi.mjs --users 50 --duration 180 --ramp 30`, gọi thẳng backend.

| Nhóm thao tác                                                | P95 trước khi sửa (`240ecc4`) | Số yêu cầu |               Lỗi | TB (ms) | P50 | P95 sau khi sửa | P99 | Max | Chỉ tiêu P95    |
| ------------------------------------------------------------ | ----------------------------: | ---------: | ----------------: | ------: | --: | --------------: | --: | --: | --------------- |
| Đọc dữ liệu (danh sách, tìm kiếm, chi tiết, gợi ý trang chủ) |             2.007 (không đạt) |      8.083 |                 0 |      51 |  36 |         **153** | 275 | 697 | < 1.000 ms: đạt |
| Gợi ý tính khi yêu cầu (liên quan, mua cùng)                 |                         1.246 |      2.377 |                 0 |      35 |  21 |         **104** | 292 | 677 | < 1.500 ms: đạt |
| Ghi có giao dịch (đăng ký, địa chỉ, lượt xem, giỏ hàng)      |                         1.177 |      2.376 |                 0 |      17 |  12 |          **45** |  85 | 236 | < 2.000 ms: đạt |
| Xác nhận đơn hàng (`POST /api/orders`)                       |                         1.269 |        468 | 0 (1 từ chối 409) |      26 |  19 |          **66** |  97 | 144 | < 2.000 ms: đạt |

- **Lỗi tìm thấy nhờ đo lại:** với danh mục lớn gấp 4, trang danh sách sắp theo "phổ biến" chạy lại
  truy vấn con đếm số đã bán và vị trí trong danh mục cho từng sản phẩm, đọc hơn 430.000 dòng mỗi
  lần mở. MySQL dùng hết CPU nên mọi thao tác khác chậm theo.
- **Cách sửa:** tính thứ tự phổ biến của cả danh mục một lần bằng `GROUP BY` và hàm cửa sổ, rồi chỉ
  nạp đầy đủ các sản phẩm của trang cần trả (`ProductPopularityRepositoryImpl`). Thứ tự sản phẩm
  không đổi, có test so với cách sắp cũ. Tổng số yêu cầu xử lý được tăng từ 36,9 lên 71,4 mỗi giây.
- **Tính lại gợi ý trong lúc tải:** 553 lượt, xong sau hạn hẹn P50 1,2 s, P95 2,6 s, lâu nhất 3,9 s.
  Cộng hạn hẹn 3 s hoặc 30 s: khoảng 5,6 s sau thao tác rõ ý và 33 s sau lượt xem (P95).
- **Tính lại gợi ý mỗi đêm:** lô 560 khách mất trung bình 12,4 ms mỗi khách, tức khoảng 21 phút cho
  100.000 khách (chỉ tiêu < 30 phút).

### Staging qua internet (chỉ đọc)

Workflow "Đo staging": `--read-only --users 50 --duration 120`, chạy từ máy của GitHub ở Iowa (Hoa Kỳ)
tới máy ảo ở Hồng Kông, qua HTTPS và Caddy. Riêng mở kết nối TCP mất khoảng 180 ms, `/actuator/health`
trả byte đầu sau khoảng 540 ms (gồm cả bắt tay TLS), nên số đo gồm cả đường truyền dài hơn nhiều so
với khách ở Việt Nam.

| Nhóm thao tác          | P95 trước khi sửa (`240ecc4`) | Số yêu cầu | Lỗi | P50 | P95 sau khi sửa (`5db77d6`) | P99 |   Max | Chỉ tiêu P95    |
| ---------------------- | ----------------------------: | ---------: | --: | --: | --------------------------: | --: | ----: | --------------- |
| Đọc dữ liệu            |             3.573 (không đạt) |      4.440 |   0 | 250 |                     **530** | 748 | 1.319 | < 1.000 ms: đạt |
| Gợi ý tính khi yêu cầu |             2.339 (không đạt) |      1.496 |   0 | 207 |                     **262** | 348 |   817 | < 1.500 ms: đạt |

Số yêu cầu xử lý được tăng từ 16,4 lên 47,8 mỗi giây. Ngay sau khi đo, máy ảo 4 GB dùng 1,9 GB RAM và
chưa dùng swap. Nhật ký đầy đủ: lần chạy 51995646417 (trước) và 51996071036 (sau) trên GitHub Actions.

### Lighthouse Accessibility (giao diện Bento)

Trang chủ, danh sách, chi tiết sản phẩm, giỏ hàng, thanh toán, đăng nhập: **100 điểm cả 6 trang**
(Lighthouse 13.6.0, bản build production, chế độ desktop).

## Kết quả đo ngày 04/11/2026 (danh mục Tiki, giao diện cũ)

Giữ lại để so sánh; bản cam kết và KPI K3, K8 dùng số của lần đo này.

### Môi trường

- Code: `main` tại commit `2e70260`. Backend chạy file jar, ml-service chạy uvicorn, MySQL 8.4 trong Docker.
- CSDL: danh mục mẫu 1.050 sản phẩm và dữ liệu mô phỏng seed 2026 (354 tài khoản, 1.496 đơn).
- Máy đo có 4 vCPU. Backend, ml-service và MySQL bị ghim vào **2 vCPU** (`taskset`,
  `docker update --cpuset-cpus`) cho giống máy ảo staging (2 vCPU); script tạo tải chạy trên 2 vCPU còn lại.
- Gọi thẳng backend `http://localhost:8080`: **không** có độ trễ mạng internet và không qua Caddy
  như staging. Số đo vì vậy là thời gian xử lý của hệ thống, chưa gồm đường truyền tới người dùng.

### Tải 50 khách đồng thời

Lệnh: `node perf/tai-dong-thoi.mjs --users 50 --duration 180 --ramp 30`. Có 50 khách ảo, mỗi
khách nghỉ 0,5–1,5 giây giữa 2 thao tác. Số đo lấy trong 180 giây sau khi đủ 50 khách.

| Nhóm thao tác                                                | Số yêu cầu |               Lỗi | TB (ms) | P50 |     P95 | P99 | Max | Chỉ tiêu P95    |
| ------------------------------------------------------------ | ---------: | ----------------: | ------: | --: | ------: | --: | --: | --------------- |
| Đọc dữ liệu (danh sách, tìm kiếm, chi tiết, gợi ý trang chủ) |      7.878 |                 0 |      76 |  44 | **284** | 496 | 953 | < 1.000 ms: đạt |
| Gợi ý tính khi yêu cầu (liên quan, mua cùng)                 |      2.308 |                 0 |      37 |  17 | **138** | 318 | 701 | < 1.500 ms: đạt |
| Ghi có giao dịch (đăng ký, địa chỉ, lượt xem, giỏ hàng)      |      2.305 |                 0 |      24 |  12 |  **91** | 198 | 432 | < 2.000 ms: đạt |
| Xác nhận đơn hàng (`POST /api/orders`)                       |        442 | 0 (1 từ chối 409) |      35 |  20 | **119** | 242 | 378 | < 2.000 ms: đạt |

- Tổng có 12.933 yêu cầu trong 185 giây, khoảng 70 yêu cầu mỗi giây.
- **Từ chối 409:** 1 lần đặt hàng bị trả "Giỏ hàng đang trống". Đây là quy tắc chạy đúng, không
  phải lỗi hệ thống: khi đọc giỏ, hệ thống tự loại dòng đã hết hàng (BR-11). Sản phẩm trong giỏ đã
  bị khách khác mua hết giữa lúc xem trước và lúc đặt.
  - Bản script đo lần này tính 409 là lỗi. Bản trong repo đã tách 409 thành cột riêng.
- **Gợi ý liên quan:** trong 180 giây đo, backend không lần nào phải bỏ chờ ml-service (quá
  500 ms) để chuyển sang gợi ý theo quy tắc.
- **Tính lại gợi ý trong lúc tải:** có 276 lượt tính lại. Mỗi lượt xong sau hạn hẹn P50 1,3 s,
  P95 2,3 s, lâu nhất 4,4 s. Hạn hẹn là 3 s sau giỏ hàng/đặt đơn và 30 s sau lượt xem. Như vậy
  gợi ý đổi trong khoảng 7,4 s sau thao tác rõ ý (chỉ tiêu ≤ 10 s) và khoảng 34 s sau lượt xem
  (chỉ tiêu ≤ 1 phút).

### Lighthouse Accessibility (KPI K8: ≥ 90 mỗi trang)

Đo trên bản build production (`vite build`), chế độ desktop, khách đã đăng nhập, có 1 sản phẩm
trong giỏ.

| Trang                      | Trước khi sửa | Sau khi sửa |
| -------------------------- | ------------: | ----------: |
| Trang chủ                  |            96 |         100 |
| Danh sách sản phẩm         |           100 |         100 |
| Chi tiết sản phẩm          |            96 |         100 |
| Giỏ hàng                   |            96 |         100 |
| Thanh toán                 |           100 |         100 |
| Đăng nhập (chưa đăng nhập) |            96 |         100 |

Đã sửa:

- **Nút "Xem sản phẩm" ở trang chủ:** chữ xanh trên nền đồng chỉ đạt tương phản 3,6:1, cần ≥ 4,5:1.
  Đổi sang nền đồng sáng hơn (`--accent-on-deep`), đạt 5,3:1.
- **Liên kết giữa đoạn chữ** (như "Đăng ký" ở trang đăng nhập, đường dẫn ở trang chi tiết):
  trước đây chỉ khác màu chữ xung quanh, nay có gạch chân.
- **Ảnh trong dòng giỏ hàng:** là một liên kết không có tên, trùng đích với tên sản phẩm ngay bên
  cạnh. Đã bỏ khỏi thứ tự phím Tab và khỏi trình đọc màn hình.
