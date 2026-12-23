# api: backend Express + MongoDB

Express 5, TypeScript, Mongoose, MongoDB 8.0 (replica set). Trình duyệt chỉ gọi service này; nó gọi ml-service nội bộ (chờ tối đa 500 ms, lỗi thì dùng quy tắc dự phòng) và VNPay.

## Cấu trúc

| Thư mục                         | Vai trò                                                                  |
| ------------------------------- | ------------------------------------------------------------------------ |
| `src/modules/<tên>/`            | Từng nghiệp vụ: `routes → controller → service → repository → model`     |
| `src/core/`                     | CSDL và giao dịch, lỗi và kiểm tra dữ liệu vào, JWT, giờ Việt Nam, email |
| `src/clients/`                  | Gọi ml-service, VNPay                                                    |
| `src/jobs.ts`, `src/startup.ts` | Việc định kỳ; việc chạy 1 lần lúc khởi động (tạo admin, nạp dữ liệu mẫu) |
| `seed/`                         | Danh mục sản phẩm mẫu, cây câu hỏi khảo sát                              |
| `tests/`                        | Vitest + supertest trên MongoDB tạm trong bộ nhớ                         |

## Chạy (trong `api/`)

```powershell
docker compose up -d --wait mongo   # MongoDB ở cổng 27018
npm ci
npm run dev                         # http://localhost:8080, lần đầu tự nạp 4.212 sản phẩm
npx vitest run                      # không cần Docker; lần đầu tải MongoDB về node_modules/.cache
```

Biến môi trường và giá trị mặc định: `src/config/env.ts`. Service không tự đọc `.env`.
