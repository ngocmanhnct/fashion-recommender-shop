# database/: bản MySQL cũ (không còn dùng)

Từ 23/12/2026 hệ thống dùng MongoDB: lược đồ ở `api/src/modules/*/*.model.ts`, dữ liệu mẫu ở `api/seed/`, tự nạp lúc `api/` khởi động lần đầu.

`schema.sql` và `seed-data.sql` là dump của CSDL MySQL ngày 11/12/2026 (Flyway V16, 30 bảng nghiệp vụ), chỉ giữ để đối chiếu với từ điển dữ liệu trong `docs/dac-ta-yeu-cau.md` Mục 3. Không có file nào trong thư mục này được dùng khi chạy.
