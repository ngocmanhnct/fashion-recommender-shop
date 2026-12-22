# Kịch bản khách mô phỏng (không phải người dùng thật)

Các file ở đây là kịch bản do sinh viên và Claude viết, chạy bằng máy (Playwright điều khiển trình duyệt Chromium thật, hoặc gọi API) trên bản chạy đầy đủ của website. Mục đích là rà soát lỗi. **Không có người thật nào tham gia**, nên kết quả không có điểm SUS, không có cảm nhận và không thay cho thực nghiệm người dùng ở `../../UAT_USABILITY_REPORT.MD` Mục 1–6.

| File | Nội dung | Kết quả |
|---|---|---|
| `kich-ban-10-khach.cjs` | 10 khách, mỗi khách 6 tác vụ T1–T6, trên máy tính, iPhone 13, Pixel 7, iPad Mini; 8 khách có thao tác sai cố ý hoặc đi đường khác | `ket-qua/10-khach-truoc.json`, `10-khach-sau.json` |
| `tim-kiem.py` | 154 từ khóa thông dụng, đếm từ khóa ra đúng loại hàng | `ket-qua/tim-kiem.json`, `tim-kiem-sau.txt` |
| `khao-sat-ngau-nhien.py` | 400 lượt đi ngẫu nhiên cây khảo sát | `ket-qua/khao-sat-ngau-nhien.txt` |
| `thao-tac-sai.cjs`, `thao-tac-sai-quan-tri.cjs` | Dữ liệu sai, bấm nhiều lần, 4 khách tranh món cuối, xem đơn của người khác, quản trị viên nhập sai | `ket-qua/thao-tac-sai*.txt` |
| `thao-tac-kho.cjs` | Bấm đúp nút Đặt hàng, 2 thẻ trình duyệt, hết phiên, quay lại, tải lại trang | `ket-qua/thao-tac-kho.txt` |
| `mo-moi-trang.cjs` | Mở 47 địa chỉ trên 3 cỡ màn hình (141 lượt), kiểm tra lỗi JavaScript, lỗi 5xx, ảnh hỏng, tràn ngang | `ket-qua/mo-moi-trang.txt` |

- Trước khi sửa: commit `001a2fc`. Sau khi sửa: commit `9b6c4c9` (PR #241).
- Ngày chạy: 23/12/2026, máy Linux trong container, CSDL có 4.212 sản phẩm H&M.
- Mật khẩu quản trị lấy từ biến môi trường `ADMIN_EMAIL`, `ADMIN_PASSWORD`, không ghi trong file.

Chạy lại: bật cả cụm (frontend `:3000`, backend `:8080`), tạo mã giảm giá `THUNGHIEM` giảm 10%, rồi trong thư mục này chạy `node kich-ban-10-khach.cjs sau` (cần Playwright; đặt `NODE_PATH` tới `frontend/node_modules` nếu chưa cài toàn cục), `python3 tim-kiem.py`, `python3 khao-sat-ngau-nhien.py 400`. Kịch bản tạo tài khoản, đơn hàng và sửa tồn kho thật trong CSDL, chỉ chạy trên máy thử.
