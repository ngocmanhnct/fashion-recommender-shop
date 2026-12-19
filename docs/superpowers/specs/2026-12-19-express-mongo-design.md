# Chuyển backend Spring Boot + MySQL sang Express + MongoDB

Ngày 19/12/2026. Môn mới bắt buộc Express.js + MongoDB. Chỉ sửa code; tài liệu tiểu luận cũ không cần giữ cho khớp.

## Quyết định đã chốt

| Câu hỏi | Chốt |
|---|---|
| Backend | Express 5 + TypeScript, chia theo module, mỗi module `routes → controller → service → repository → model` |
| ml-service | Giữ Python/FastAPI, chỉ đổi tầng dữ liệu MySQL → MongoDB (pymongo) |
| Dữ liệu cũ | Không chuyển; MongoDB bắt đầu trống, nạp danh mục H&M + admin lúc khởi động, sinh lại dữ liệu mô phỏng |
| Cách chuyển | Dựng song song trong `api/`, chuyển hẳn khi qua toàn bộ E2E rồi xóa `backend/` |
| Hợp đồng API | Giữ nguyên đường dẫn, JSON, mã lỗi, ProblemDetail, cổng 8080, `/actuator/health`, tên biến môi trường |

## Kiến trúc `api/`

```
api/src/
  app.ts            tạo Express app (không listen)
  server.ts         kết nối Mongo → seed → job định kỳ → listen :8080
  config/env.ts     đọc biến môi trường bằng Zod
  core/             db (kết nối, counters, transaction), http (lỗi, ProblemDetail, validate),
                    auth (jwt, guards), text (NFC, bỏ dấu), time (giờ Việt Nam), logger
  modules/<tên>/    <tên>.routes.ts, .controller.ts, .service.ts, .repository.ts, .model.ts, .schemas.ts
api/tests/          cùng cấu trúc src/, Vitest + supertest + mongodb-memory-server (replica set)
```

- Module gọi nhau qua service, không gọi thẳng repository của module khác.
- `/api/admin/*` gắn sau `requireRole('ADMIN')` ở chỗ gắn router; route khác tự khai quyền.
- Header `Authorization` có token sai/hết hạn thì 401 kể cả trên API công khai (giống resource server của Spring).

## Quy ước dữ liệu MongoDB

- **Mã là số nguyên** (`_id: number`) sinh bằng collection `counters` (`findOneAndUpdate $inc`): frontend tính ảnh/hình vẽ từ mã số, URL và ml-service dùng mã số.
- Tên collection = tên bảng cũ (snake_case, `orders` giữ nguyên), tên trường camelCase.
- Nhúng khi dữ liệu con chỉ sống cùng cha: dòng đơn trong đơn, ảnh trong sản phẩm, đáp án trong câu hỏi khảo sát. Biến thể là collection riêng `product_variant` (giỏ hàng, đơn hàng, khóa tồn kho trỏ tới mã biến thể).
- Trường tính sẵn thay `@Formula`: `product.soldCount`, `ratingCount`, `ratingSum`, `minPrice` cập nhật trong cùng giao dịch với thao tác làm chúng đổi.
- Tìm kiếm không dấu theo đầu từ: trường `searchText` (chữ thường, bỏ dấu, đ → d), regex `(^| )từ`.
- Thời gian lưu `Date` (UTC thật). API trả dạng `LocalDateTime` cũ (`YYYY-MM-DDTHH:mm:ss`, giờ Việt Nam) để frontend không đổi.
- Tiền là số nguyên VNĐ.
- Giao dịch nhiều document qua `withTransaction` (tự thử lại khi `TransientTransactionError`/`WriteConflict`), thay `TransactionRetry` + `SELECT … FOR UPDATE`. Trừ kho bằng `updateOne({_id, stock: {$gte: q}}, {$inc: {stock: -q}})` trong giao dịch.
- MongoDB chạy replica set 1 node (`--replSet rs0`) vì giao dịch cần replica set.

## Giai đoạn

0 Nền tảng + đăng nhập · 1 Sản phẩm · 2 Mua hàng · 3 Thanh toán · 4 Tương tác · 5 Quản trị, phân tích · 6 ml-service · 7 Chuyển hẳn (compose, CI, xóa Spring Boot, tài liệu).

Kiểm chứng: test Vitest từng module; cuối cùng bộ E2E Playwright có sẵn chạy trên cụm Express.
