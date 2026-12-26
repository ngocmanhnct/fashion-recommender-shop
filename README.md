# Website bán hàng có tích hợp học máy trong gợi ý mua hàng và phân nhóm khách hàng

- **Môn học:** Tiểu luận chuyên ngành, HCMUTE, ngành Công nghệ phần mềm
- **Sinh viên:** Đoàn Ngọc Mạnh (23110124)
- **GVHD:** ThS. Nguyễn Minh Đạo
- **Báo cáo tiểu luận:** [23110124_TLCN.pdf](23110124_TLCN.pdf) (bản cuối 27/12/2026, 168 trang, cùng nội dung với `submission_docs/REPORT.PDF`); hồ sơ nộp Khoa ở [submission_docs/](submission_docs/)
- **Mã nguồn:** GitHub https://github.com/ngocmanhnct/fashion-recommender-shop (nơi làm việc chính, CI/CD), bản sao trên GitLab của Khoa https://gitlab.com/kltl-ute/271k/tl-04 (nhánh `main`)

Website thương mại điện tử (danh mục sản phẩm H&M, trước 04/12/2026 là Tiki) tích hợp học máy cho hai bài toán:
- **Gợi ý mua hàng:** hybrid, kết hợp gợi ý theo nội dung, sản phẩm hay mua cùng, khảo sát sở thích lần đầu, loại hàng quan tâm và bán chạy/đang bán chạy; cập nhật gần thời gian thực theo hành vi của khách (trang chủ có hàng "Vì bạn vừa xem"). Khi đủ dữ liệu (từ 5.000 lượt mua trúng ứng viên trong 5 tuần), mô hình xếp hạng học máy (gradient boosting) thay công thức.
- **Phân nhóm khách hàng:** K-Means trên R, F, M, chọn K bằng Elbow và Silhouette.

| Thành phần | Công nghệ | Thư mục |
|---|---|---|
| Backend API | Spring Boot (Java 21), Flyway | `backend/` |
| Giao diện | React + Vite, hệ thống giao diện "Bento" (`docs/he-thong-giao-dien.md`) | `frontend/` |
| Dịch vụ học máy | FastAPI (Python, uv) | `ml-service/` |
| Cơ sở dữ liệu | MySQL 8.4 | `database/`, `backend/src/main/resources/db/migration/` |
| Triển khai | Docker Compose, GitHub Actions, Caddy | `deploy/staging/`, `.github/workflows/` |
| Tài liệu | Đặc tả, coding convention, hệ thống giao diện, Postman, báo cáo tuần | `docs/` |
| Hồ sơ nộp Khoa | Theo checklist của Khoa | `submission_docs/` |

## 1. Môi trường triển khai thực tế

- **Staging:** https://fashionshop-staging.eastasia.cloudapp.azure.com. Mỗi lần merge vào `main`, CI tự build và deploy lên đây. Máy ảo tạm tắt từ 14/12 đến 21/12/2026 để giữ credit Azure, từ tối 21/12 bật lại và chạy liên tục. Khi máy tắt, trang không mở được và job "Deploy staging" báo lỗi kết nối SSH (xem bảng nợ kỹ thuật).
- **Giám sát:** UptimeRobot (gói miễn phí) kiểm tra `/actuator/health` (phải có `"status":"UP"`) và trang chủ staging mỗi 5 phút, gửi email khi lỗi. Trang trạng thái công khai: https://stats.uptimerobot.com/hOhfzy7MHT.
- **Sao lưu và rollback:** staging tự sao lưu CSDL mỗi đêm (giữ 7 bản), script `tai-ban-sao-luu.ps1` tải bản mới nhất ra ngoài máy ảo; quay về bản cũ bằng workflow "Rollback staging" trong tab Actions. Hướng dẫn khôi phục: [deploy/staging/README.md](deploy/staging/README.md).
- **Cập nhật thư viện:** Dependabot (`.github/dependabot.yml`) mở PR nâng phiên bản mỗi thứ Hai.
- **Tài khoản test:** tài khoản quản trị viên và tài khoản khách hàng mẫu được gửi riêng cho hội đồng. Mật khẩu không ghi trong repository để đảm bảo 0 secret bị lộ.
- **Thanh toán:** VNPay môi trường test (từ 17/12/2026 là `sandbox.vnpaytest.vn`, PR #216; thẻ test của VNPay, không trừ tiền thật).

## 2. Hướng dẫn chạy máy nội bộ

**Yêu cầu:** Docker Desktop, JDK 21, Node.js LTS, Python và [uv](https://docs.astral.sh/uv/).

```powershell
# 1. Cấu hình: tạo .env từ mẫu rồi điền MYSQL_ROOT_PASSWORD, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
#    (VNPAY_* chỉ cần khi thử thanh toán)
copy .env.example .env

# 2. Cơ sở dữ liệu (MySQL trong Docker, cổng 3306)
docker compose up -d mysql

# 3. Backend (cổng 8080). Lần chạy đầu, Flyway tạo toàn bộ bảng, hệ thống tự nạp
#    4.212 sản phẩm mẫu H&M (khoảng 1 phút) và tạo tài khoản admin theo ADMIN_EMAIL/ADMIN_PASSWORD
cd backend
.\mvnw.cmd spring-boot:run

# 4. Dịch vụ học máy (terminal khác)
cd ml-service
uv run fastapi dev app/main.py

# 5. Giao diện (terminal khác), mở địa chỉ Vite in ra (mặc định http://localhost:5173)
cd frontend
npm install
npm run dev
```

**Chạy cả cụm bằng Docker (không cần cài JDK, Node, uv):** sau bước 1, chạy `docker compose up -d --build --wait` ở gốc repo, mở http://localhost:3000 (backend ở cổng 8080). Tắt backend, ml-service đang chạy trên máy trước để không trùng cổng.

**Dữ liệu khách mô phỏng (để thấy gợi ý và phân nhóm):** trong `ml-service/`, đặt `SIM_DEMO_PASSWORD` rồi chạy `uv run python -m app.simulation`: sinh khoảng 300 khách `@mophong.test` và 6 tài khoản demo (`demo.vip`, `demo.tietkiem`, `demo.ngungmua`, `demo.chixem`, `demo.khaosat`, `demo.moi`). Chi tiết ở [ml-service/README.md](ml-service/README.md).

**Kiểm thử:**
- Backend: `.\mvnw.cmd verify` trong `backend/` (dùng CSDL riêng `fashionshop_test`, có báo cáo JaCoCo).
- ML service: `uv run pytest` trong `ml-service/`.
- Frontend: `npm test` trong `frontend/` (Vitest, không cần backend; `npm run test:coverage` kèm độ phủ).
- Đầu cuối (E2E): sau `docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d --build --wait`, chạy `npm run test:e2e` trong `frontend/` (Playwright, 9 luồng: đăng nhập, giỏ hàng, đặt hàng, admin đổi trạng thái đơn, khảo sát, mã giảm giá, đánh giá, yêu thích, quên mật khẩu; cách đặt biến admin xem `docs/coding-convention.md` Mục 2.6).
- API: import `docs/postman/fashion-shop.postman_collection.json` vào Postman.

**Lỗi hay gặp:**
- Nếu Windows có sẵn dịch vụ MySQL80 thì cổng 3306 có thể bị chiếm; tắt dịch vụ đó trước khi chạy.
- Muốn nạp lại dữ liệu mẫu từ đầu: `docker compose down -v`, sau đó làm lại bước 2 và 3. Lệnh này xóa dữ liệu local.

## 3. Danh mục nợ kỹ thuật (Technical Debt)

| Vị trí / Mô-đun | Vấn đề hiện tại | Rủi ro | Kế hoạch xử lý |
|---|---|---|---|
| Ảnh sản phẩm | 4.191/4.212 sản phẩm mẫu H&M có ảnh thật (1 ảnh mỗi sản phẩm, màu bán nhiều nhất, `frontend/public/anh-hm/`); 21 sản phẩm còn lại và mọi biến thể màu khác dùng chung ảnh đó hoặc ảnh minh họa theo danh mục | Ảnh có thể không khớp màu của biến thể khách đang chọn | Khi bán thật, admin nhập ảnh riêng cho từng sản phẩm (đã có ô ảnh trong trang quản trị sản phẩm) |
| Xem lại mã nguồn | Đề tài 1 người nên Pull Request do sinh viên tự xem lại, không có người thứ hai duyệt | Lỗi thiết kế mà công cụ không bắt được có thể lọt | 6 job CI bắt buộc, từ 27/12/2026 gồm cả cổng chất lượng SonarQube (không đạt thì không merge được); khi có thêm người thì bật "Require approvals" |
| Sao lưu CSDL staging | Bản sao lưu mỗi đêm nằm trên chính máy ảo; bản ngoài máy ảo chỉ có khi máy cá nhân chạy script `tai-ban-sao-luu.ps1` | Mất máy ảo trong lúc máy cá nhân chưa tải thì mất dữ liệu từ lần tải trước | Khi vận hành thật: đẩy bản sao lưu lên Azure Blob Storage ở vùng khác |
| Phiên đăng nhập | JWT sống 24 giờ, chưa có refresh token (NFR-03) | Token lộ thì dùng được đến hết hạn | Ngoài phạm vi tiểu luận; ghi vào hướng phát triển |
| Chống dò mật khẩu | Bộ đếm đăng nhập sai (5 lần/15 phút thì khóa 15 phút) nằm trong bộ nhớ backend | Khởi động lại backend là mất bộ đếm; chạy từ 2 bản backend trở lên thì mỗi bản đếm riêng | Hiện chỉ chạy 1 bản nên đủ; khi mở rộng thì chuyển bộ đếm vào CSDL hoặc Redis |
| Danh mục sản phẩm mẫu | Tên, mô tả sản phẩm H&M bằng tiếng Anh; cả danh mục chỉ có 1 thương hiệu (H&M) | Khách Việt đọc khó hơn; câu khảo sát chọn kiểu mua "theo thương hiệu" gần như không đổi kết quả gợi ý | Khi bán thật, admin nhập tên, mô tả tiếng Việt và thêm thương hiệu qua trang quản trị (không cần sửa code) |
| Hạ tầng staging | Máy ảo Azure for Students 4 GB, chạy bằng credit có hạn (khoảng 1,5 USD mỗi ngày nếu chạy liên tục, còn ít). Tắt từ 14/12 đến 21/12/2026 để tiết kiệm credit, bật lại từ đó cho tới khi chấm xong | Lúc máy tắt: trang staging không mở được, job "Deploy staging" sau mỗi merge báo lỗi SSH (lỗi hạ tầng, không phải lỗi code), VNPay không gọi được IPN. Hết credit thì Azure dừng hẳn | Nếu phải tắt: bật máy và chạy lại job "Deploy staging" trước buổi demo. 2 phương án dự phòng (chạy trên máy cá nhân + Cloudflare Tunnel, hoặc AWS EC2) ở [deploy/du-phong/](deploy/du-phong/README.md) |
| Dữ liệu học máy | Số đo chính lấy trên dữ liệu giao dịch thật H&M (Kaggle, `data/hm/`): 10 gợi ý đầu, kết hợp mô hình xếp hạng với món khách mua gần đây, trúng 20,9% so với 11,9% của bán chạy 7 ngày (tính mọi món khách mua trong tuần kiểm tra, kể cả mua lại). Website không gợi ý lại món đã mua; nếu chỉ tính sản phẩm mới, mô hình xếp hạng trúng 15,7% so với 10,3% (toàn bộ khách) và 14,5% so với 12,9% trên nhóm giày, túi, phụ kiện. Hai cách tính dùng tập khách khác nhau nên không so trực tiếp. Với phân nhóm, nhóm khách VIP mua lại 79,4% so với 10,2% của nhóm đã lâu không mua. Mô hình xếp hạng chỉ dùng khi cửa hàng có từ 5.000 lượt mua trúng ứng viên trong 5 tuần (ít hơn thì kém công thức, đo trên H&M), nên website demo với dữ liệu mô phỏng (300 khách) dùng công thức hybrid. Cửa hàng chưa có khách thật nên chưa đo được tỷ lệ bấm gợi ý (CTR) trên khách thật; thử nghiệm A/B cần hàng trăm khách mỗi nhóm nên để ở hướng phát triển | Số đo trên H&M (quần áo của một hãng) có thể khác hành vi khách của cửa hàng này | Khi có khách thật: đọc CTR ở trang quản trị; mô hình xếp hạng tự dùng khi đủ dữ liệu; thử nghiệm A/B ở hướng phát triển |
