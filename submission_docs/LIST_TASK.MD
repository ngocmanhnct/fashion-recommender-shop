# LIST_TASK: ĐỀ TÀI, MỤC TIÊU VÀ BẢNG PHÂN CÔNG CÔNG VIỆC

> Cập nhật 11/12/2026. Nguồn: `ke-hoach-15-tuan.md`, `docs/dac-ta-yeu-cau.md` và lịch sử PR trên GitHub. Đề tài do 1 sinh viên thực hiện, nên mọi đầu việc do một người phụ trách. Cột "Tuần" lấy theo kế hoạch 15 tuần; cột "Trạng thái" tính đến 11/12. Từ Tuần 7, một số việc làm sớm hơn kế hoạch.

## 1. Thông tin đề tài

- **Tên đề tài:** Website bán hàng có tích hợp học máy trong gợi ý mua hàng và phân nhóm khách hàng
- **Sinh viên:** Đoàn Ngọc Mạnh (thực hiện một mình, đóng góp 100%)
- **GVHD:** ThS. Nguyễn Minh Đạo
- **Thời gian:** 15 tuần, từ 10/09/2026 đến 23/12/2026

**Mục tiêu:**
1. Xây dựng website thương mại điện tử đầy đủ luồng mua hàng.
2. Gợi ý sản phẩm cá nhân hóa theo hướng hybrid (theo nội dung, hay mua cùng, khảo sát lần đầu, bán chạy), cập nhật gần thời gian thực.
3. Phân nhóm khách hàng bằng K-Means trên R, F, M, chọn K bằng Elbow và Silhouette.

**Công nghệ:**
- Backend: Spring Boot (Java 21), MySQL, Flyway.
- Frontend: React/Vite.
- Học máy: FastAPI (Python, scikit-learn).
- Hạ tầng: Docker Compose, GitHub Actions, SonarQube Cloud, gitleaks, staging trên Azure, UptimeRobot.
- Kiểm thử: JUnit + JaCoCo, pytest + pytest-cov, Vitest, Playwright.
- Thanh toán: VNPay sandbox.

## 2. Bảng phân công theo mô-đun

| # | Mô-đun / đầu việc | US | Tuần | Phụ trách | Trạng thái (11/12) |
|---|---|---|---|---|---|
| 1 | Khảo sát thực tiễn, so sánh đối thủ, KPI nháp | | 1 | Mạnh | Xong |
| 2 | Đặc tả yêu cầu: US, BR, từ điển dữ liệu, NFR | | 2 | Mạnh | Xong, cập nhật liên tục |
| 3 | Thiết kế: kiến trúc, ERD, sơ đồ | | 3 | Mạnh | Xong |
| 4 | Dựng khung: monorepo, Docker Compose, CI 6 job, SonarQube, gitleaks | | 4 | Mạnh | Xong (PR #2-#4); thêm job Deploy staging (PR #22) |
| 5 | Xác thực JWT, đăng ký, đăng nhập | US-04, 05 | 5 | Mạnh | Xong (PR #6, #8) |
| 6 | Quản trị sản phẩm, phân loại 2 tầng | US-16 | 5-6 | Mạnh | Xong (PR #7, #8, #12) |
| 7 | Nạp danh mục sản phẩm mẫu | | 6, 13 | Mạnh | Xong: bộ Tiki 1.050 sản phẩm (PR #13, #14); từ 04/12 đổi sang danh mục H&M 4.212 sản phẩm, 55 danh mục có quần áo (PR #184, #185), bộ Tiki giữ lại để đổi về được |
| 8 | Trang người dùng: danh sách, tìm kiếm, chi tiết | US-01, 02, 03 | 6 | Mạnh | Xong (PR #15) |
| 9 | Giỏ hàng | US-06, 07, 08 | 6 | Mạnh | Xong (PR #16) |
| 10 | Đặt hàng, địa chỉ, lịch sử đơn, hủy đơn | US-09, 10, 11, 20 | 6 | Mạnh | Xong (PR #17) |
| 11 | Quản trị đơn hàng | US-17 | 6 | Mạnh | Xong (PR #18) |
| 12 | Thanh toán VNPay sandbox | US-10 | 6 | Mạnh | Xong (PR #19) |
| 13 | Chốt sản phẩm và metric (bản cam kết Bước 3) | | 7 | Mạnh, GVHD | Bản cuối 20/11 (21 chức năng, KPI K1–K8, 4 điều chỉnh đề xuất), sinh viên ký 27/11; văn bản ở `COMMITMENT_STEP3.MD` |
| 14 | Quản trị: danh sách khách hàng | US-18 | 7 | Mạnh | Xong (PR #56) |
| 15 | Khảo sát lần đầu cho người dùng mới | US-23 | 7-8 | Mạnh | Xong (PR #37, Flyway V5); 04/11 hỏi kỹ hơn, lọc theo giới tính, quét đủ 7.377 đường trả lời (PR #125, #127, Flyway V11, V12) |
| 16 | Dữ liệu cho học máy: dữ liệu mô phỏng, EDA | | 8 | Mạnh | Xong (PR #43, #46) |
| 17 | Phân nhóm khách hàng (RFM + K-Means) và trang quản trị | US-19 | 9 | Mạnh | Xong (PR #55, #56, #60) |
| 18 | Gợi ý sản phẩm: liên quan và cá nhân hóa | US-12, 13 | 10 | Mạnh | Xong (PR #52, #53); đo tỷ lệ bấm gợi ý (PR #54); ưu tiên tương tác gần đây, hàng "Vì bạn vừa xem" (PR #68) |
| 19 | Kiểm thử toàn diện, coverage, hoàn thiện pipeline có deploy | | 11 | Mạnh | Phần lớn đã xong: độ phủ và deploy staging (PR #22), giám sát UptimeRobot (PR #61), test frontend (PR #62), test đầu cuối (PR #64), tổng duyệt toàn hệ thống sửa 14 lỗi (PR #107), sao lưu CSDL và rollback staging, đo tải 50 người dùng (P95 đạt) và Lighthouse (PR #114), kế hoạch và ca kiểm thử `TEST_PLAN_AND_CASES.MD` (PR #112) |
| 20 | Triển khai và thực nghiệm ≥ 10 người dùng (SUS) | | 12-13 | Mạnh | Staging đã chạy từ 22/10. Không làm thực nghiệm người dùng: không tìm được người tham gia, 06/11 sinh viên quyết định bỏ (hạn chế ghi ở luận văn mục 7.6) |
| 21 | Luận văn, slide, video demo | | 13-15 | Mạnh | Luận văn xong: `REPORT.PDF` bản cuối 23/12, 168 trang, 8 chương theo Mẫu 5 mới của Khoa; slide bảo vệ 21 trang đã soạn. Còn lại: quay video demo, xuất slide PDF |
| 22 | Yêu thích, đánh giá sản phẩm | US-14, 15 | 9 | Mạnh | Xong (PR #75, #76) |
| 23 | "Thường được mua cùng" ở giỏ hàng | | 9 | Mạnh | Xong (PR #74) |
| 24 | Mã giảm giá; tặng mã theo nhóm; tự tặng mã khi vào nhóm | US-21, 22, 24, 26 | 9 | Mạnh | Xong (PR #82, #83, #84, #110) |
| 25 | Hồ sơ nhóm khách hàng, danh sách cần chăm sóc | US-25 | 9 | Mạnh | Xong (PR #79) |
| 26 | Thử nghiệm A/B gợi ý | US-13 | 9 | Mạnh | Đã làm (PR #85, #87, #110), bỏ ngày 16/11/2026 vì chưa có khách thật; để ở hướng phát triển |
| 27 | Bảng điều khiển quản trị | US-26 | 9 | Mạnh | Xong (PR #88) |
| 28 | Hồ sơ cá nhân, quên mật khẩu qua email | US-04, US-05 | 9 | Mạnh | Xong (PR #91) |
| 29 | Làm mới giao diện; ảnh sản phẩm | | 9-14 | Mạnh | Xong: giao diện (PR #77), ảnh minh họa CC0/public domain cho 42/42 danh mục Tiki (PR #129, #131, #135); 09–10/12 ảnh thật H&M cho 4.191/4.212 sản phẩm (PR #198) và giao diện "Bento" (PR #199, #201, #202) |
| 30 | Phân loại "Màu sắc" cho sản phẩm mẫu; đánh giá nhanh sau khi nhận hàng | US-15 | 10 | Mạnh | Xong (PR #133, #134) |
| 31 | Kiểm chứng gợi ý và phân nhóm trên dữ liệu mua hàng thật H&M | | 10 | Mạnh | Xong (PR #141, #144–#147): thêm "đang bán chạy", đo trên 1,36 triệu khách |
| 32 | Mô hình xếp hạng học máy cho gợi ý theo hành vi | US-12 | 10 | Mạnh | Xong (PR #166): H&M trúng@10 15,7% so với bán chạy 7 ngày 10,3%; dùng khi có từ 5.000 lượt mua |
| 33 | Chiến dịch tặng mã có nhóm đối chứng, lãi tăng thêm | US-24 | 12 | Mạnh | Xong (PR #177, Flyway V14) |
| 34 | Gợi ý: thành phần "loại hàng quan tâm" | US-12 | 13 | Mạnh | Xong (PR #186, #188): trên dữ liệu mô phỏng trúng@10 10,2% → 18,8% |
| 35 | Khảo sát và lý do gợi ý theo danh mục H&M | US-12, 23 | 14 | Mạnh | Xong (PR #204, #206; issue #203, #205) |
| 36 | Hồ sơ nộp Khoa theo checklist (submission_docs) | | 7-15 | Mạnh | Đủ các file bắt buộc trừ báo cáo trùng lặp (PLAGIARISM_REPORT.PDF) và VIDEO.TXT; không làm thực nghiệm người dùng (ghi ở `UAT_USABILITY_REPORT.MD`, hạn chế ở mục 7.6 luận văn); 22/12 xuất lại `REPORT.PDF`; 22/12 thêm `REFERENCES.MD` (danh mục tài liệu tham khảo, đánh dấu 19 tài liệu tiếng Anh), cập nhật `TEST_PLAN_AND_CASES.MD` theo số liệu 17/12 |

## 3. Tỷ lệ đóng góp

| Thành viên | Vai trò | Tỷ lệ |
|---|---|---|
| Đoàn Ngọc Mạnh | Toàn bộ: phân tích, thiết kế, lập trình, kiểm thử, triển khai, viết báo cáo | 100% |

Việc dùng công cụ AI (Claude) được kê khai trong AI_LOG.MD, theo TC2.3. Từ 31/10, phần lập trình, kiểm thử và thao tác Git của các mục 18, 19, 22–36 do Claude thực hiện theo yêu cầu và lựa chọn của sinh viên (AI_LOG dòng 36 trở đi).
