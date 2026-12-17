# frontend: giao diện React

React 19 + Vite (JavaScript), định tuyến bằng `react-router` v8, gọi backend qua axios (`src/services/apiClient.js`, địa chỉ lấy từ `VITE_API_BASE_URL`, mặc định `http://localhost:8080`). Giao diện theo hệ thống "Bento" (`docs/he-thong-giao-dien.md`): mọi màu, chữ, bo góc là biến ở đầu `src/index.css`.

## Cấu trúc `src/`

| Thư mục              | Nội dung                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pages/`             | Mỗi tệp 1 trang: trang chủ (gợi ý, "Vì bạn vừa xem"), sản phẩm, giỏ hàng, thanh toán, đơn hàng, khảo sát, yêu thích, ưu đãi, hồ sơ... |
| `pages/admin/`       | Trang quản trị: bảng điều khiển, sản phẩm, danh mục, thương hiệu, đơn hàng, khách hàng, phân nhóm, mã giảm giá, hiệu quả gợi ý        |
| `components/`        | Thành phần dùng chung (`Layout`, `RecommendationGrid`, `SurveyNotice`, `BoughtTogether`...)                                           |
| `context/`, `hooks/` | Đăng nhập (`useAuth`), giỏ hàng (`useCart`), trạng thái khảo sát                                                                      |
| `services/`          | Gọi API, lưu trữ trình duyệt (token, giỏ của khách chưa đăng nhập)                                                                    |

## Lệnh (trong `frontend/`)

```powershell
npm install
npm run dev              # http://localhost:5173, cần backend đang chạy
npx prettier --write .   # format
npx eslint .             # lint
npm test                 # Vitest (tests/), không cần backend
npm run test:coverage    # kèm độ phủ: coverage/index.html
npm run test:e2e         # Playwright (e2e/), cần cả cụm: docker compose up -d --build --wait
npm run build            # bản build vào dist/
```

`VITE_API_BASE_URL` được đóng vào JS lúc build; bản Docker và staging đặt qua build arg.
