# Tiến độ chuyển backend sang Express + MongoDB

Cập nhật: 23/12/2026. Đã xong cả 8 giai đoạn (0–7) trên nhánh `huy_dev`; `backend/` đã xóa. Việc còn lại nằm ở mục "Trước khi merge". Thiết kế chi tiết ở `docs/superpowers/specs/2026-12-19-express-mongo-design.md`.

## Quyết định đã chốt

| Vấn đề | Quyết định |
|---|---|
| Lý do đổi | Môn mới bắt buộc Express + MongoDB; tài liệu tiểu luận cũ không cần giữ khớp |
| Backend | Express 5 + TypeScript, chia theo module: `routes → controller → service → repository → model` |
| CSDL | MongoDB qua Mongoose, chạy replica set (giao dịch nhiều bản ghi cần chế độ này) |
| ml-service | Giữ Python/FastAPI, chỉ đổi phần dữ liệu từ MySQL sang MongoDB (pymongo) |
| Dữ liệu cũ | Bắt đầu MongoDB từ trống: nạp danh mục H&M, tạo admin lúc khởi động, sinh lại dữ liệu mô phỏng |
| Cách chuyển | Dựng song song trong `api/`, giữ `backend/` để đối chiếu, chạy qua toàn bộ test E2E rồi mới chuyển hẳn |
| API | Giữ nguyên đường dẫn, JSON, mã lỗi, dạng lỗi ProblemDetail, cổng 8080, tên biến môi trường, `/actuator/health` |
| Mã (id) | Vẫn là số nguyên, sinh bằng collection `counters` (frontend chọn ảnh minh họa theo mã sản phẩm) |
| Cách làm việc | Xong mỗi giai đoạn thì chạy `tsc`, `eslint`, `vitest`, báo cáo rồi chờ duyệt mới làm tiếp |

## Đã làm

Kết quả kiểm tra lần cuối (trong `api/`): `npx tsc --noEmit` không lỗi, `npx eslint .` không lỗi, `npx prettier --check .` đạt, `npx vitest run` 94/94 test đạt. Trong `ml-service/`: `uv run ruff check .` không lỗi, `uv run pytest` 233 test đạt.

### Giai đoạn 0: nền tảng

- Khung dự án: `package.json`, TypeScript (ESM, NodeNext), ESLint, Prettier (cùng cấu hình với frontend), Vitest.
- `src/config/env.ts`: đọc biến môi trường bằng Zod, sai thì dừng ngay lúc khởi động.
- `src/core/`:
  - `http/`: lỗi trả dạng ProblemDetail, kiểm tra dữ liệu vào bằng Zod, phân trang.
  - `db/`: kết nối MongoDB, sinh mã số (`counters`), giao dịch có `beforeCommit`/`afterCommit`.
  - `auth/`: JWT HS256 (hết hạn 24 giờ), middleware `requireAuth`, `requireRole`.
  - `text/`, `time/`: chuẩn hóa chữ (NFC, bỏ dấu), giờ Việt Nam, đồng hồ thay được trong test.
  - `mail/`: gửi email qua nodemailer.
- `src/app.ts`: helmet, CORS, log, `/actuator/health`; mọi router `/api/admin/*` nằm sau `requireRole('ADMIN')`.
- Module `auth`: đăng ký, đăng nhập, khóa 15 phút sau 5 lần sai, hồ sơ, đổi mật khẩu, quên/đặt lại mật khẩu qua email, tạo admin từ `.env`.
- Test: MongoDB trong bộ nhớ (`mongodb-memory-server`, replica set), mỗi file test 1 CSDL riêng.

### Giai đoạn 1: sản phẩm

- Danh mục, thương hiệu: CRUD cho admin, trùng tên (bỏ dấu, không phân biệt hoa thường) thì 409, còn sản phẩm thì không xóa được.
- Sản phẩm, biến thể theo phân loại 2 tầng, xóa mềm, SKU duy nhất.
- Số tóm tắt lưu sẵn trên sản phẩm thay cho `@Formula`: giá thấp/cao nhất, tồn kho, số đã bán, điểm đánh giá, vị trí trong danh mục.
- Tìm kiếm khớp đầu từ, không phân biệt dấu ("giay" ra "Giày", "áo" không ra "Cao"); lọc, sắp xếp, gợi ý từ khóa.
- Sản phẩm liên quan, "Thường được mua cùng": gọi ml-service trước, lỗi thì dùng quy tắc.
- Ghi lượt xem và yêu cầu tính lại gợi ý (`recompute_request`).
- Nạp danh mục H&M (4.212 sản phẩm) lúc khởi động khi chưa có sản phẩm nào.

### Giai đoạn 2: mua hàng

- Giỏ hàng (`/api/cart`): giỏ khách chưa đăng nhập, gộp sau đăng nhập, tự bỏ dòng ngừng bán/hết hàng, tối đa 99 mỗi dòng và 50 dòng.
- Sổ địa chỉ (`/api/addresses`): tối đa 10, luôn đúng 1 địa chỉ mặc định.
- Đặt hàng (`/api/orders`): xem trước, đặt, danh sách, chi tiết, hủy.
  - Phí ship 30.000đ, miễn phí từ 500.000đ.
  - Tổng tiền khác lúc xem trước thì 409; gửi lại cùng `idempotencyKey` trả đơn cũ.
  - Chống bán vượt kho: khóa tài khoản và trừ kho có điều kiện trong 1 giao dịch.
  - Hủy đơn: hoàn kho, trả lượt mã giảm giá, tạo hoàn tiền nếu đã thanh toán.
- Admin quản lý đơn (`/api/admin/orders`): lọc, tìm theo mã đơn/email/số điện thoại, chuyển trạng thái lần lượt, hủy, xác nhận hoàn tiền thủ công.
- Mã giảm giá (`/api/admin/vouchers`, `/api/vouchers/me`): thời hạn theo giờ Việt Nam, lượt dùng tăng có điều kiện, giảm tối đa bằng tiền hàng trừ 5.000đ.

### Giai đoạn 3: thanh toán

- `src/clients/vnpay.client.ts`: VNPay sandbox 2.1.0, ký và kiểm tra chữ ký HMAC-SHA512 (mã hóa URL giống `URLEncoder` của Java), tạo link, gọi API hoàn tiền.
- `src/modules/payment/`:
  - `POST /api/orders/{id}/payment-url`: link hết hạn sau 15 phút hoặc đúng hạn đơn, lấy mốc sớm hơn.
  - `/api/payments/vnpay/return` và `/ipn`: xử lý chung, chạy lại nhiều lần vẫn đúng; trả mã 00/01/02/04/97 như VNPay quy định.
  - Tiền về sau khi đơn đã hủy thì ghi nhận và tạo hoàn tiền.
  - Hoàn tiền tự động gọi VNPay tối đa 3 lần rồi chuyển FAILED; admin chuyển khoản tay rồi xác nhận.
- `src/jobs.ts`: tự hủy đơn ONLINE quá 30 phút chưa trả tiền (mỗi 5 phút), gọi hoàn tiền (mỗi phút); lần sau chỉ chạy khi lần trước xong, lỗi không làm dừng; tắt bằng `SCHEDULING_ENABLED=false`.
- Test: chữ ký sai, sai số tiền, đơn không tồn tại, IPN gửi lại, khách hủy ở trang VNPay, hoàn tiền thất bại 3 lần, tự hủy quá hạn và trả tiền muộn, lịch chạy việc định kỳ.

### Giai đoạn 4: tương tác

- Đánh giá sản phẩm (`/api/products/{id}/reviews`, `/reviews/me`, `/api/reviews/pending`): chỉ khách có đơn Đã giao mới đánh giá được, gửi lại là sửa, điểm trung bình lưu sẵn trên sản phẩm.
- Yêu thích (`/api/wishlist`): tối đa 100, ẩn sản phẩm ngừng bán, đổi danh sách thì yêu cầu tính lại gợi ý.
- Gợi ý trang chủ (`/api/recommendations/me`): đọc danh sách ml-service ghi vào collection `recommendation`, nguồn BEHAVIOR/SURVEY theo ngưỡng BR-19, chưa có thì bán chạy; hàng "Vì bạn vừa xem / vừa thêm vào giỏ" trong 24 giờ.
- Lượt hiện, lượt bấm gợi ý (`/api/recommendations/events`, token ADMIN bị bỏ qua) và tỷ lệ bấm cho admin (`/api/admin/recommendations/ctr`).
- Khảo sát lần đầu (`/api/survey`): cây câu hỏi rẽ nhánh, thu hẹp theo dịp, lọc đồ nam/nữ, gợi ý theo phong cách (ml-service trước, lỗi thì theo quy tắc), lưu kết quả và sở thích, bỏ qua.
  - Cây câu hỏi lấy bằng cách chạy migration V1–V16 trên 1 MySQL tạm rồi xuất ra `api/seed/survey-tree.json` (18 câu, 95 đáp án, 364 liên kết danh mục); nạp vào MongoDB lúc khởi động khi chưa có.
- Lỗi kiểm tra dữ liệu lồng nhau đặt tên trường kiểu Spring (`answers[0].questionCode`).

### Giai đoạn 5: quản trị và phân tích

- Khách hàng (`/api/admin/customers`): tìm theo họ tên (không phân biệt dấu) hoặc email, lọc theo nhóm (`NONE` là chưa phân nhóm), chi tiết kèm thống kê đơn, lịch sử đơn.
- Phân nhóm (`/api/admin/segments`): lần huấn luyện gần nhất, số liệu từng nhóm; hồ sơ nhóm (doanh thu, nhịp mua, danh mục, giới tính, tuổi, khách cần chăm sóc BR-44) và ưu đãi gợi ý.
- Chiến dịch tặng mã (`/api/admin/segments/{code}/campaigns`, `/api/admin/campaigns`): cả nhóm, khách cần chăm sóc, hoặc tự tặng khách mới vào nhóm; nhóm đối chứng, trần số khách, lãi tăng thêm. Việc định kỳ tự tặng chạy mỗi phút.
- Bảng điều khiển (`/api/admin/dashboard`): theo ngày giờ Việt Nam, tối đa 366 ngày.
- ml-service (giai đoạn 6) phải ghi đúng 3 collection `segment_model`, `customer_segment`, `account_segment` (`_id` là mã tài khoản) theo `src/modules/segment/segment.model.ts`.
- Lỗi cũ tìm thấy và đã sửa:
  - Cấu hình `transactionAsyncLocalStorage` nằm ở `mongo.ts`, test không nạp file này nên trước đây test chạy không có giao dịch. Đã chuyển sang `core/db/transaction.ts` và thêm `tests/core/transaction.test.ts`.
  - Lưu khảo sát (`PUT /api/survey/me`) trả 500 khi chạy trong giao dịch thật, vì dùng lệnh `count` bị MongoDB cấm trong giao dịch.
  - Tham số ngày không có thật (`2031-13-01`) trả 500 thay vì 400.

### Giai đoạn 6: ml-service

- Thay SQLAlchemy, PyMySQL bằng pymongo; kết nối qua `MONGODB_URI` như backend. Thuật toán gợi ý, xếp hạng, phân nhóm giữ nguyên.
- Đọc và tính ngoài giao dịch, chỉ bước ghi kết quả nằm trong giao dịch (MongoDB hủy giao dịch quá 60 giây). Giờ UTC trong CSDL đổi sang giờ Việt Nam ngay khi đọc (`app/clock.py`).
- Khóa `GET_LOCK` của MySQL thay bằng khóa có hạn 30 giây trong `worker_lock`; tiến trình chết thì bản khác tự lấy lại khóa.
- Vector sản phẩm chỉ dựng lại khi tên, mô tả, danh mục, thương hiệu, giá đổi thật, vì đơn nào cũng làm `updatedAt` của sản phẩm đổi. Thêm chỉ mục `updatedAt` cho `product`, `orders` trong `api/`.
- Dữ liệu mô phỏng ghi đúng model của backend và tính lại số đã bán, điểm đánh giá lưu sẵn trên sản phẩm. Notebook EDA đọc MongoDB.
- Test tự bật `mongod` tạm, không đụng CSDL dev.
- Chạy thử 2 service thật trên mongod tạm: 306 khách mô phỏng, 560 yêu cầu tính lại xử lý hết, 0 lỗi; thêm 1 món vào giỏ thì gợi ý đổi sau khoảng 4 giây.
- Với danh mục H&M, seed mặc định, phân nhóm ra 3 nhóm (Silhouette 0,44, ARI 0,40); seed 2027 ra 5 nhóm. Đã so R/F/M đọc từ MongoDB với giá trị tính trong bộ nhớ: khớp hoàn toàn.

### Giai đoạn 7: chuyển hẳn

- `api/Dockerfile`; `docker-compose.yml`, staging và bản demo dự phòng chạy MongoDB thay MySQL. Tên service, tên image vẫn là `backend` nên Caddy, job deploy không đổi.
- MongoDB trên máy dev mở cổng 27018, tránh MongoDB cài sẵn trên Windows (27017). Staging có mật khẩu và sao lưu mỗi đêm bằng `mongodump`.
- CI: job backend chạy Prettier, ESLint, TypeScript, Vitest; job ml-service chạy MongoDB bằng `docker run`; SonarQube đọc độ phủ của `api/`.
- Kiểm tra: E2E Playwright 6/6 đạt trên cả cụm Docker; mở 40 trang bằng khách, admin và ẩn danh với dữ liệu mô phỏng, không API nào lỗi, không lỗi JavaScript; test `api/` 94/94, frontend 413/413, ml-service 233/233.
- Lỗi bắt được khi chạy thử cấu hình staging: MongoDB không khởi động lại được vì không ghi đè được file khóa cũ. Đã sửa, thử lại sao lưu, khôi phục và khởi động lại đều đúng.
- Xóa `backend/`; viết lại `CLAUDE.md`, README, quy ước code.

### Sau giai đoạn 7: đưa các thay đổi mới của `main` (đến 23/12) vào

Nhánh `main` vẫn được sửa trên bản Spring Boot trong lúc chuyển đổi. Đã merge vào `huy_dev`, giữ việc xóa `backend/` và viết lại phần Java sang `api/`:

- Tìm kiếm hiểu cách gọi thông dụng: `modules/catalog/search-dictionary.ts` (bảng từ chép nguyên từ `SearchDictionary.java`).
- Khảo sát hỏi sâu theo loại đồ (migration V17): thêm 6 câu vào `api/seed/survey-tree.json` (24 câu, 133 đáp án). Cây được ghi đè theo file lúc khởi động nên CSDL đã nạp cây cũ tự có câu mới.
- Ẩn đáp án "Thương hiệu" khi cửa hàng có dưới 2 thương hiệu; giữ loại quần áo đã chọn dù ít món trong tầm giá.
- Chặn đường dẫn ảnh không phải `http(s)://` hoặc `/`, giá tối đa 1 tỷ đồng, thông báo khi JSON gửi lên hỏng.
- ml-service: khảo sát vừa làm lại được tính nặng hơn trong hồ sơ gợi ý.
- Phần `frontend/` và tài liệu của `main` lấy nguyên. Dependabot bỏ theo `main`.
- Kiểm tra: `api/` 107/107, ml-service 241/241, frontend 432/432, E2E 6/6; đi khảo sát có câu chi tiết trên trình duyệt và thử tìm kiếm với 4.212 sản phẩm H&M đều đúng.

## Trước khi merge vào `main`

1. Thêm `MONGO_ROOT_PASSWORD` vào `.env` trên máy ảo staging (`deploy/staging/README.md` Mục 4).
2. Job CI đổi tên từ "Backend (Spring Boot)" thành "Backend (Express)": nếu nhánh `main` đang bắt buộc check tên cũ thì sửa trong Settings → Branches, nếu không PR không merge được.

## Lưu ý

- CI trên GitHub chưa chạy thật với bản này (chỉ chạy khi mở PR vào `main`).
- Tài liệu tiểu luận cũ (`submission_docs/`, báo cáo tuần, `database/`, phần kiến trúc trong đặc tả) vẫn mô tả bản Spring Boot + MySQL, chưa xóa.
