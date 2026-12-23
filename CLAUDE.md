# CLAUDE.md — Website bán hàng thời trang tích hợp ML

Monorepo 3 service + 1 CSDL, chạy bằng Docker Compose trên 1 VPS. Từ 23/12/2026 backend là Express + MongoDB (yêu cầu của môn học), thay bản Spring Boot + MySQL cũ; bản cũ chỉ còn trong lịch sử Git (thư mục `backend/`, commit `21b4608` trở về trước). Quá trình chuyển đổi: `docs/tien-do-express-mongo.md`, thiết kế: `docs/superpowers/specs/2026-12-19-express-mongo-design.md`.

## Kiến trúc

- `api/` — Express 5 + TypeScript (ESM, NodeNext), Mongoose. Chia theo module: `src/modules/<tên>/` gồm `*.routes → *.controller → *.service → *.repository → *.model`. Phần dùng chung ở `src/core/` (db, http, auth, text, time, mail), gọi dịch vụ ngoài ở `src/clients/` (ml-service, VNPay), việc định kỳ ở `src/jobs.ts`. Trong Docker service này tên `backend`, cổng 8080.
- `frontend/` — React + Vite (JavaScript, không TypeScript), `react-router` v8 (import từ `'react-router'`). `pages/` (1 file = 1 route), `components/`, `hooks/`, `services/` (bọc API bằng axios, dùng chung `apiClient.js`), `context/`. Route khai trong `App.jsx`.
- `ml-service/` — FastAPI, Python 3.13, quản lý bằng **uv** (không dùng pip/`requirements.txt`). `app/recommendation/` (gợi ý), `app/segmentation/` (RFM + K-Means), `app/recompute/` (tiến trình lấy việc từ `recompute_request`), `app/simulation/` (dữ liệu mô phỏng).
- MongoDB 8.0, **luôn chạy replica set** (giao dịch cần chế độ này).

**React không bao giờ gọi thẳng FastAPI**: mọi request qua `api/`, `api/` gọi ml-service nội bộ (`clients/ml-service.client.ts`, chờ tối đa 500 ms, lỗi thì dùng quy tắc dự phòng). Vì vậy ml-service cố ý không cấu hình CORS.

Đặc tả nghiệp vụ (US-01 đến US-26, BR-01 đến BR-49, BR-46 đã bỏ): `docs/dac-ta-yeu-cau.md`. Từ điển dữ liệu ở Mục 3, sơ đồ (Mermaid) ở Mục 8–11 của tài liệu đó; đổi model `api/src/modules/*/*.model.ts` thì sửa cả Mục 3. Khác nhau thì code đúng.

## CSDL: quy ước và chỗ dễ sai

- Tên collection = tên bảng cũ (`orders`, `product_variant`, `account_segment`...), trường camelCase, `_id` là số nguyên lấy từ collection `counters` (`nextId` trong `core/db/counters.ts`, `next_id` trong `ml-service/app/db.py`: 2 nơi dùng chung bộ đếm). Vài collection có `_id` là mã tài khoản: `survey_result`, `account_segment`, `segment_entry`.
- Thời gian lưu `Date` UTC. API trả chuỗi giờ Việt Nam không kèm múi giờ (`toLocalDateTime`), frontend hiện nguyên giá trị. ml-service đổi sang giờ Việt Nam ngay khi đọc, đổi về UTC ngay trước khi ghi (`app/clock.py`). `account.birthdate` là chuỗi `YYYY-MM-DD`.
- Tiền luôn là số nguyên VNĐ, không dùng số thực.
- Giao dịch: `withTransaction` (`core/db/transaction.ts`), session truyền ngầm bằng AsyncLocalStorage nên repository không cần tham số session. Hàm bên trong có thể bị chạy lại khi xung đột: phải chạy lại được, không gửi email hay gọi HTTP bên trong (dùng `afterCommit`). Lệnh `count` (`estimatedDocumentCount`) bị cấm trong giao dịch.
- Giao dịch mở quá 60 giây bị MongoDB hủy: ml-service đọc và tính ngoài giao dịch, chỉ bước ghi mới dùng `run_transaction`.
- Số tóm tắt lưu sẵn trên `product` (giá thấp/cao nhất, tồn kho, số đã bán, điểm đánh giá): ghi thẳng vào `orders`, `review`, `product_variant` mà không cập nhật thì trang web sai. Đổi biến thể qua `refreshProductSummary`.
- API đồng bộ chỉ mục theo model lúc khởi động (`syncIndexes`): chỉ mục tạo tay trong CSDL sẽ bị xóa. Thêm chỉ mục thì khai trong model.
- Không có migration. Đổi tên hay xóa trường khi đã có dữ liệu thật thì tự viết script chuyển.
- `segment_model`, `customer_segment`, `account_segment`, `recommendation` chỉ ml-service ghi, `api/` chỉ đọc.
- Thêm collection có dữ liệu của tài khoản thì thêm vào `RESET_BY_ACCOUNT_ID` hoặc `RESET_BY_ID` (`ml-service/app/simulation/writer.py`); test đỏ nếu quên.

## Backend (`api/`)

- Lỗi trả theo ProblemDetail (RFC 9457): ném lớp lỗi trong `core/http/errors.ts`; lỗi kiểm tra dữ liệu vào (Zod) có thêm `errors` (tên trường → thông báo).
- Mọi `/api/admin/*` nằm sau `requireRole('ADMIN')` trong `app.ts`; route mới khai trong `routes.ts`.
- JWT HS256, hết hạn 24 giờ. `JWT_SECRET` trống thì sinh khóa ngẫu nhiên mỗi lần khởi động (phải đăng nhập lại); đặt thì tối thiểu 32 ký tự. Admin tạo từ `ADMIN_EMAIL`, `ADMIN_PASSWORD` lúc khởi động, không đăng ký được qua API.
- Bộ đếm đăng nhập sai nằm trong bộ nhớ: chỉ đúng khi chạy 1 bản backend.
- Biến môi trường khai và kiểm tra ở `src/config/env.ts`; chuỗi rỗng coi như không đặt. API không tự đọc `.env`: chạy trên máy thì nạp biến vào terminal trước.
- `trust proxy` đang bật cho mọi nguồn: backend phải đứng sau Caddy khi mở ra internet.
- Tên sản phẩm, danh mục, thương hiệu lưu dạng Unicode NFC; so trùng tên và tìm kiếm bỏ dấu, không phân biệt hoa thường (`core/text/normalize.ts`).
- Tìm kiếm đổi cách gọi thông dụng sang chữ có trong dữ liệu ("mũ" → "nón", "jean" tìm cả trong mô tả, tên màu so với phân loại): thêm từ mới thì thêm 1 dòng ở `modules/catalog/search-dictionary.ts`. "đỏ" phải gõ dấu vì bỏ dấu trùng "đồ".
- Khảo sát: câu chi tiết của đáp án (`detailQuestionId`) hỏi ngay sau câu hiện tại, mỗi câu tối đa 1 lần. Đường đi viết ở 3 nơi, sửa thì sửa cả 3: `survey.service.ts`, `frontend/src/services/surveyFlow.js`, `ml-service/app/simulation/survey.py`.
- Chống bán vượt kho: trừ kho có điều kiện trong giao dịch đặt hàng; mọi đường hủy đơn phải hoàn kho, trả lượt mã giảm giá và tạo hoàn tiền nếu đã trả.
- VNPay môi trường test `sandbox.vnpaytest.vn` (trang `sandbox.vnpayment.vn` cũ báo lỗi 71). Thiếu `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` thì chỉ có COD.
- Danh mục mẫu: `api/seed/hm-catalog.json` (4.212 sản phẩm H&M) chỉ nạp khi chưa có sản phẩm nào; đổi file bằng `CATALOG_SEED_LOCATION` (vd `seed/tiki-catalog.json`), tắt bằng `CATALOG_SEED_ENABLED=false`. Không sửa tay file JSON: sửa script `ml-service/scripts/build_*_catalog.py` rồi chạy lại. Cây khảo sát ở `api/seed/survey-tree.json`, nối đáp án với danh mục **theo tên**, ghi đè vào CSDL mỗi lần khởi động.
- Test: Vitest + supertest trên MongoDB tạm (`mongodb-memory-server`), mỗi file test 1 CSDL riêng.

## Frontend

- Vitest ở `frontend/tests/`, E2E Playwright ở `frontend/e2e/` (cách viết: `docs/coding-convention.md` Mục 2.5, 2.6). Chạy từ thư mục `frontend/`.
- `VITE_API_BASE_URL` đóng cứng vào JS lúc build: đổi địa chỉ thì build lại image.
- Giao diện tông tím (`docs/he-thong-giao-dien.md`): dùng biến ở `:root` của `index.css`, không viết mã màu trực tiếp. Chữ trong ngăn kéo, chân trang không được trùng chữ trên thanh trên cùng (test E2E tìm theo chữ).
- Gợi ý luôn hiện qua `components/RecommendationGrid.jsx` để ghi lượt hiện, lượt bấm.
- Chưa dùng `eslint-plugin-react` (chưa hỗ trợ ESLint 10); không ép cài bằng `--legacy-peer-deps`.
- "Network Error" có thể là lỗi CORS hoặc backend không chạy: xem Console của trình duyệt. Origin được phép: `CORS_ALLOWED_ORIGINS`.

## ml-service

Chi tiết thuật toán, cách đánh giá: `ml-service/README.md`.

- Chạy bằng `uv run fastapi dev app/main.py`; không thêm `uvicorn.run()` vào `main.py`.
- Chỉ 1 tiến trình lấy việc trên 1 CSDL: khóa có hạn 30 giây trong `worker_lock`. Bản thứ 2 chỉ đứng chờ.
- Ghi kiểu numpy vào MongoDB sẽ lỗi: đổi sang `int`/`float` trước.
- numpy, scikit-learn chạy 1 luồng (biến `OMP_NUM_THREADS=1`... trong Dockerfile), nhiều luồng chậm hơn hẳn.
- Mô hình xếp hạng chỉ dùng khi có từ 5.000 lượt mua trúng ứng viên trong 5 tuần; dữ liệu mô phỏng ít hơn nên dùng công thức hybrid.
- Test tự bật `mongod` tạm (trong PATH hoặc bản mà test của `api/` đã tải), hoặc dùng `ML_TEST_MONGODB_URI`.
- Dữ liệu Kaggle H&M gốc (`data/hm/raw/`, `data/hm/mau/`) không bao giờ commit (luật cuộc thi cấm chia sẻ lại).

## Triển khai và CI

- Docker trên máy dev: MongoDB mở ở cổng **27018** (27017 hay bị MongoDB cài sẵn trên Windows chiếm), chỉ nghe trên máy, không mật khẩu. Kết nối: `mongodb://localhost:27018/fashionshop?directConnection=true` (mặc định của `api/` và `ml-service/`). Dùng `replicaSet=rs0` từ máy sẽ lỗi vì node tên `mongo:27017` chỉ có trong mạng Docker.
- Staging (`deploy/staging/`, máy ảo Azure): MongoDB có mật khẩu `MONGO_ROOT_PASSWORD` (chỉ chữ và số), sao lưu mỗi đêm bằng `mongodump`. Secret thật chỉ nằm ở `~/fashionshop/.env` trên máy ảo hoặc GitHub Secrets. Thêm file cấu hình mới cho máy ảo thì sửa dòng `scp` ở cả `ci.yml` và `rollback.yml`.
- CI (`.github/workflows/ci.yml`): backend, frontend, ml-service, Docker + E2E, SonarQube Cloud, gitleaks, rồi deploy staging khi vào `main`. `sonar.qualitygate.wait` cố ý không bật. Thêm thư mục mã nguồn/test thì sửa `sonar-project.properties` (thư mục không tồn tại làm lần quét lỗi).
- gitleaks quét toàn bộ lịch sử Git nhưng không bắt được mật khẩu người tự đặt. Secret thật lỡ commit thì coi như đã lộ: vô hiệu ở nơi cấp trước, rồi mới tạo cái mới.
- File `.sh` phải là LF, `.bat` phải là CRLF (`.gitattributes`).
- Lỗi tìm thấy thì mở GitHub Issue theo mẫu `bao-loi.yml`, PR sửa ghi `Fixes #<số>`.

## Quy ước code

Đầy đủ ở `docs/coding-convention.md`. TypeScript, React: ESLint 10 + Prettier (`printWidth` 100, nháy đơn). Python: Ruff (dòng 100 ký tự), docstring cho package và hàm public. Chú thích, thông báo lỗi viết tiếng Việt.

## Lệnh hay dùng

```powershell
# Cả cụm (gốc repo): frontend http://localhost:3000, backend :8080
docker compose up -d --build --wait
docker compose logs -f backend
docker compose exec backend node -e "fetch('http://ml-service:8000/recompute/status').then(r=>r.text()).then(console.log)"
docker compose exec mongo mongosh fashionshop
docker compose down                 # thêm -v là XÓA luôn dữ liệu

# Chỉ MongoDB, 3 service chạy trên máy
docker compose up -d --wait mongo

# api/
npm run dev
npx tsc --noEmit; npx eslint .; npx prettier --check .; npx vitest run

# frontend/
npm run dev
npx eslint .; npx prettier --check .; npm test
npm run test:e2e                    # cần cả cụm đang chạy

# ml-service/
uv sync
uv run fastapi dev app/main.py
uv run ruff format .; uv run ruff check .; uv run pytest
uv run python -m app.simulation     # sinh khách mô phỏng (cần có sản phẩm trước)
```
