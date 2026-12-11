**TRƯỜNG ĐẠI HỌC SƯ PHẠM KỸ THUẬT TP. HỒ CHÍ MINH – KHOA CÔNG NGHỆ THÔNG TIN**

**CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM – Độc lập - Tự do - Hạnh phúc**

*Thành phố Hồ Chí Minh, ngày ..... tháng 11 năm 2026*

**BẢN CAM KẾT**

**SẢN PHẨM CUỐI CÙNG VÀ BỘ METRIC ĐÁNH GIÁ**

Kính gửi: Bộ môn Công nghệ Phần mềm, Khoa Công nghệ Thông tin.

**I. THÔNG TIN CHUNG**

| **Mục** | **Nội dung** |
|---|---|
| Tên đề tài | Website bán hàng có tích hợp học máy trong gợi ý mua hàng và phân nhóm khách hàng |
| Sinh viên thực hiện | Đoàn Ngọc Mạnh, MSSV 23110124, mức đóng góp 100% |
| Giảng viên hướng dẫn | ThS. Nguyễn Minh Đạo |
| Thời gian thực hiện | 15 tuần (10/09/2026 – 23/12/2026). Bản cam kết được chốt trước hạn chót Tuần 7–10 theo quy tắc G1 của Rubric (bảng tiêu chí chấm điểm của Khoa) |
| Mã nguồn | https://github.com/ngocmanhnct/fashion-recommender-shop |
| Môi trường chạy thử | https://fashionshop-staging.eastasia.cloudapp.azure.com |

**II. MÔ TẢ SẢN PHẨM CUỐI CÙNG**

Sản phẩm là một website bán hàng trực tuyến gồm 3 phần:

- **Giao diện** (React, Vite) cho khách hàng và quản trị viên: một bộ thiết kế thống nhất, có hiệu ứng chuyển động nhưng vẫn ưu tiên dễ dùng, dễ đọc và dùng tốt trên điện thoại.
- **Backend** (phần chạy trên máy chủ; Spring Boot, Java 21) và **cơ sở dữ liệu** MySQL: xử lý nghiệp vụ bán hàng.
- **Dịch vụ học máy** (FastAPI), làm 2 việc:
  - **Gợi ý sản phẩm cho từng khách** bằng mô hình kết hợp 5 nguồn: sản phẩm có nội dung tương tự (lọc theo nội dung), sản phẩm thường được mua cùng (lọc cộng tác), khảo sát sở thích lần đầu, độ phổ biến và mức đang bán chạy. Khi cửa hàng đã có đủ lịch sử mua hàng, một mô hình xếp hạng học máy (gradient boosting) học từ chính lịch sử đó để sắp xếp lại các gợi ý (kết quả ở K1); dữ liệu mô phỏng chưa đủ nên website chạy thử dùng mô hình kết hợp. Gợi ý được tính lại sau mỗi lần khách xem, thêm giỏ hoặc đặt hàng (độ trễ đo ở K3).
  - **Phân nhóm khách hàng** bằng thuật toán K-Means (tự gom những khách có cách mua giống nhau vào cùng một nhóm) theo 3 chỉ số R, F, M (giải thích ở K5). Số nhóm được chọn tự động: phương pháp Elbow tìm số nhóm mà thêm nhóm nữa không còn cải thiện nhiều, hệ số Silhouette cho biết các nhóm tách nhau rõ đến đâu (xem K5). Kết quả dùng để tự động tặng mã giảm giá theo nhóm và lập hồ sơ từng nhóm cho quản trị viên.

Quản trị viên theo dõi hiệu quả gợi ý trên trang tổng quan.

Dữ liệu dùng trong đề tài:

- **Tiki** (lấy từ Kaggle, trang chia sẻ dữ liệu): 1.050 sản phẩm, 42 danh mục, làm hàng mẫu cho website; chỉ dùng cho học tập.
- **H&M** (Kaggle): lịch sử mua hàng thật từ 20/09/2018 đến 22/09/2020 của 1.362.281 khách (46.834 sản phẩm, 31,8 triệu lượt mua), dùng để kiểm chứng gợi ý và phân nhóm. Chỉ dùng cho học tập, không đưa vào website; mã nguồn chỉ chứa số liệu tổng hợp.
- **Dữ liệu mô phỏng**: 300 khách thuộc 7 kiểu khách mua sắm, do chương trình tự sinh, không phải hành vi thật. Dùng để chạy và trình diễn website, và để kiểm tra những phần dữ liệu H&M không có (khảo sát lần đầu, lượt xem, giỏ hàng).
- **Thanh toán** trực tuyến dùng môi trường thử (sandbox) của VNPay, không trừ tiền thật.

**III. DANH SÁCH CHỨC NĂNG CỐT LÕI CAM KẾT HOÀN THÀNH**

| **STT** | **Chức năng** | **Mã US** |
|---|---|---|
| 1 | Xem danh mục, tìm kiếm, xem chi tiết sản phẩm (phân loại 2 tầng, ví dụ màu sắc và kích cỡ) | US-01, 02, 03 |
| 2 | Đăng ký, đăng nhập (giữ phiên đăng nhập bằng mã JWT) | US-04, 05 |
| 3 | Giỏ hàng cho cả khách chưa đăng nhập; tự gộp giỏ khi đăng nhập | US-06, 07, 08 |
| 4 | Đặt hàng: chọn địa chỉ giao hàng, xác nhận đơn, không bán vượt tồn kho | US-09, 10 |
| 5 | Thanh toán trực tuyến qua VNPay (môi trường thử) | US-10 |
| 6 | Lịch sử đơn hàng; khách tự hủy đơn khi đơn chưa được gửi đi, được hoàn tiền nếu đã thanh toán | US-11, 20 |
| 7 | Khảo sát sở thích lần đầu cho người dùng mới | US-23 |
| 8 | Gợi ý sản phẩm liên quan ở trang chi tiết bằng học máy; khi dịch vụ học máy lỗi thì gợi ý theo danh mục, thương hiệu | US-12 |
| 9 | Gợi ý riêng cho từng khách ở trang chủ bằng mô hình kết hợp: ưu tiên theo hành vi, chưa đủ hành vi thì theo khảo sát, chưa có khảo sát thì sản phẩm bán chạy. Có hàng “Vì bạn vừa xem”, “Vì bạn vừa thêm vào giỏ”; tự cập nhật và đánh dấu sản phẩm mới | US-13 |
| 10 | Quản trị sản phẩm: thêm, sửa, xóa, phân loại 2 tầng | US-16 |
| 11 | Quản trị đơn hàng: xem, cập nhật trạng thái | US-17 |
| 12 | Quản trị khách hàng: xem danh sách khách | US-18 |
| 13 | Quản trị phân nhóm: xem kết quả phân nhóm khách hàng (RFM + K-Means) kèm diễn giải | US-19 |
| 14 | Mã giảm giá: quản trị viên tạo, sửa, tắt mã; khách nhập mã khi thanh toán | US-21, 22 |
| 15 | Tự tặng mã giảm giá theo nhóm khách: quản trị viên đặt ưu đãi cho từng nhóm; khách vào nhóm thì nhận mã riêng, xem ở mục “Ưu đãi của bạn”; mỗi khách được tự tặng tối đa 1 mã trong 30 ngày, tính chung mọi nhóm | US-24 |
| 16 | Hồ sơ nhóm khách cho quản trị viên: doanh thu, giá trị trung bình mỗi đơn, nhịp mua, thời gian gắn bó, danh mục ưa thích, giới tính, độ tuổi; danh sách khách cần chăm sóc | US-25 |
| 17 | Danh sách yêu thích: lưu, bỏ lưu, xem danh sách; dùng làm tín hiệu cho gợi ý | US-14 |
| 18 | Đánh giá sản phẩm: khách chấm sao, nhận xét sản phẩm trong đơn đã giao; trang sản phẩm hiện điểm trung bình và các đánh giá | US-15 |
| 19 | “Thường được mua cùng” ở giỏ hàng: gợi ý sản phẩm hay được mua kèm với các sản phẩm trong giỏ (dùng lại mô hình mua cùng của học máy) | US-07 (mở rộng) |
| 20 | Hồ sơ cá nhân: sửa họ tên, giới tính, ngày sinh; đổi mật khẩu; quên mật khẩu thì nhận liên kết qua email (dùng 1 lần, hết hạn sau 30 phút) | US-04, 05 (mở rộng) |
| 21 | Trang tổng quan cho quản trị viên: doanh thu theo ngày, số đơn theo trạng thái, sản phẩm bán chạy; hiệu quả gợi ý (tỷ lệ bấm theo vị trí và theo nguồn, doanh thu từ sản phẩm được gợi ý) | US-26 |

**Ngoài phạm vi:** ứng dụng di động; cổng thanh toán thật; dịch vụ vận chuyển thật; gửi ưu đãi qua email; thực nghiệm với người dùng thật, gồm cả thử nghiệm A/B cho gợi ý (hai mục cuối là hướng phát triển).

**IV. DANH MỤC KPI NGHIỆP VỤ ĐỊNH LƯỢNG**

Website chưa có người dùng thật, nên 8 KPI (chỉ số đánh giá chính) dưới đây được đo bằng test tự động, chạy thử trên máy hoặc dữ liệu mua hàng thật của H&M (Mục II). Tính đến ngày chốt số liệu 17/11/2026, **cả 8 KPI đều đạt**; nguồn số liệu ghi ở Mục VI.

| **Mã** | **KPI** | **Cách đo** | **Ngưỡng cam kết** | **Kết quả** |
|---|---|---|---|---|
| K1 | Mức gợi ý trúng sản phẩm khách sẽ mua (tỷ lệ trúng@10, hit rate@10), đo trên dữ liệu mua hàng thật của H&M | Giấu tuần 16–22/09/2020 trong lịch sử mua hàng của H&M. Mô hình gợi ý chỉ học dữ liệu trước tuần đó, rồi chọn cho mỗi khách 10 sản phẩm họ chưa từng mua. Tỷ lệ trúng@10 là phần trăm số khách mua ít nhất 1 trong 10 sản phẩm ấy trong tuần bị giấu. Thử trên 10.000 khách chọn ngẫu nhiên trong 59.715 khách cũ có mua sản phẩm chưa từng mua trong tuần đó. Mốc so sánh: gợi ý cho mọi khách 10 sản phẩm bán chạy nhất 7 ngày trước. | Mô hình trúng nhiều hơn cách gợi ý hàng bán chạy, và phần hơn này không phải do may: khoảng tin cậy 95% của mức chênh nằm hẳn trên 0. Khoảng này tính bằng bootstrap: bốc ngẫu nhiên lại 10.000 khách (có thể trùng) 1.000 lần, mỗi lần tính một mức chênh; 95% số mức chênh ở giữa là khoảng tin cậy | **Đạt.** Mô hình trúng 15,7% số khách, cách gợi ý hàng bán chạy 10,3% (cứ 100 khách: khoảng 16 so với 10 người). Mức chênh +5,4 điểm phần trăm; khoảng tin cậy 95% từ +4,6 đến +6,1, nằm hẳn trên 0 |
| K2 | Phân nhóm phản ánh đúng hành vi mua (dữ liệu mua hàng thật của H&M) | Chia khách H&M thành nhóm (cách chia ở K5) chỉ bằng dữ liệu trước ngày 25/06/2020, rồi tính tỷ lệ quay lại mua của mỗi nhóm: phần trăm số khách mua ít nhất 1 lần trong 90 ngày sau đó (25/06–22/09/2020, hết dữ liệu). Chia đúng thì nhóm Khách VIP phải quay lại nhiều hơn hẳn nhóm Khách đã lâu không mua. | Tỷ lệ quay lại mua của nhóm Khách VIP ít nhất gấp 2 lần nhóm Khách đã lâu không mua | **Đạt.** Trong 246.559 khách của nhóm Khách VIP, 79,4% quay lại mua (gần 8 trên 10 người). Trong 532.956 khách của nhóm Khách đã lâu không mua, 10,2% quay lại (khoảng 1 trên 10 người). Gấp 7,8 lần |
| K3 | Thời gian cập nhật gợi ý theo lô sau khi khách thao tác | Gợi ý được tính lại theo lô, không đổi tức thì: thêm giỏ hoặc đặt hàng thì chờ 3 giây; xem sản phẩm thì gom lượt xem trong 30 giây rồi tính một lần. Đo 276 lần ngày 04/11, từ lúc thao tác đến lúc có gợi ý mới, trên máy thử (2 nhân xử lý như máy chủ chạy thử) khi 50 khách giả lập dùng cùng lúc. Một nửa số lần xong trong mức trung vị, 95% số lần trong mức p95. | Lần chậm nhất không quá 60 giây sau khi thêm giỏ hoặc đặt hàng, không quá 2 phút sau khi xem sản phẩm (đã gồm 30 giây gom lượt xem) | **Đạt.** Thêm giỏ hoặc đặt hàng: trung vị 4,3 giây, p95 5,3 giây, chậm nhất 7,4 giây. Xem sản phẩm: trung vị 31,3 giây, p95 32,3 giây, chậm nhất 34,4 giây |
| K4 | Người dùng mới có gợi ý ngay | Test tự động lấy gợi ý trang chủ cho 1 tài khoản mới tạo (chưa xem, chưa mua, chưa làm khảo sát). Test chạy lại ở mọi lần CI; trên nhánh main, từ 26/10 đến 17/11 chạy 59 lần, mỗi lần 1 tài khoản mới. | Mọi lần kiểm thử (100%), tài khoản mới đều nhận danh sách gợi ý, không trống, không lỗi | **Đạt.** 59/59 lần; tài khoản mới nhận ngay danh sách sản phẩm bán chạy |
| K5 | Độ tách biệt giữa các nhóm khách | Chia khách thành nhóm bằng K-Means theo R, F, M (số ngày từ lần mua gần nhất, số lần mua, tổng tiền). Điểm Silhouette (−1 đến 1) càng cao thì khách cùng nhóm càng giống nhau, các nhóm càng tách xa; từ 0,26 đến 0,50 là có nhóm nhưng chưa rõ hẳn, nên K2 kiểm tra thêm ý nghĩa thực tế. | Điểm Silhouette từ 0,3 trở lên, trên cả dữ liệu H&M và dữ liệu mô phỏng | **Đạt.** 0,375 trên dữ liệu H&M, 0,384 trên dữ liệu mô phỏng |
| K6 | Không bán quá số hàng còn trong kho | Test tự động cho 2 khách cùng lúc đặt 1 sản phẩm chỉ còn 1 cái trong kho, chạy lại mỗi khi mã nguồn thay đổi. | Không đơn nào vượt số hàng trong kho; số hàng trong kho không bao giờ âm | **Đạt.** 1 đơn thành công, đơn kia bị từ chối vì hết hàng; kho còn 0 |
| K7 | Tự tặng mã giảm giá đúng người, kịp thời | Test tự động kiểm tra 6 tình huống: 3 lần khách vừa vào nhóm có chương trình tự tặng mã phải nhận đúng mã; 3 lần không được nhận (đã ở nhóm trước khi bật chương trình, nhận lặp, chưa đủ 30 ngày từ mã trước). Trên nhánh main, từ 04/11 đến 17/11 chạy 32 lần. | 100% khách đủ điều kiện nhận đúng mã, chậm nhất khoảng 1 phút sau khi vào nhóm; khách không đủ điều kiện không nhận | **Đạt** 32/32 lần chạy test. Chạy thử trên máy: khách nhận mã khoảng 23 giây sau khi đơn chuyển sang Đã giao |
| K8 | Giao diện dễ đọc, dễ thao tác cho mọi người | Lighthouse, công cụ miễn phí của Google, chấm điểm Accessibility (khả năng tiếp cận: trang dễ đọc, dễ thao tác với mọi người) bằng cách dò lỗi như chữ quá nhạt so với nền. Chấm trên 4 trang chính: trang chủ, chi tiết sản phẩm, giỏ hàng, thanh toán. | Cả 4 trang chính đạt từ 90 điểm Accessibility trở lên (thang 0–100) | **Đạt.** Cả 4 trang đều 100 điểm |

**V. BẢNG METRIC KỸ THUẬT VÀ CÁC ĐIỀU CHỈNH ĐỀ XUẤT**

| **Metric** | **Chuẩn cam kết và cách đo** | **Hiện trạng** |
|---|---|---|
| ***TC2.2. Mức độ hoàn thiện sản phẩm*** |  |  |
| Chức năng cốt lõi; khối lượng so với cam kết | 100%: đủ 21 chức năng ở Mục III, kiểm tra bằng trình diễn trên website chạy thử và test tự động trên CI (hệ thống tự chạy kiểm tra mỗi khi mã nguồn thay đổi) | 21/21 (100%) |
| Lỗi chặn khi trình diễn | 0 lỗi chặn khi trình diễn trước hội đồng | Chưa trình diễn; 6 kịch bản đầu cuối (máy tự thao tác như người dùng) đạt trên CI |
| Môi trường chạy | **Điều chỉnh** (Rubric: bản chính thức có người dùng thật): bản chạy thử (staging) công khai trên máy chủ Azure, tự cập nhật sau mỗi lần gộp mã mới vào nhánh chính (main) | Đang chạy (địa chỉ ở Mục I); chưa có người dùng thật |
| ***TC2.4. Chất lượng mã nguồn*** |  |  |
| Lỗi lint (mã viết sai quy ước) | 0 lỗi trên 1.000 dòng mã: các công cụ Checkstyle, Spotless, ESLint, Prettier, Ruff kiểm tra trên CI, còn lỗi là CI không đạt | 0 |
| Lỗi Blocker, Critical; mã trùng lặp | 0 lỗi Blocker, Critical (2 mức nghiêm trọng nhất); trùng lặp ≤ 3%. Đo bằng SonarQube Cloud (công cụ phân tích chất lượng mã) trên toàn bộ mã nhánh main | Cổng chất lượng (điều kiện tối thiểu cho mã mới) đạt ở commit 005c19c: 0 lỗi mới, trùng lặp mã mới 0,2% |
| Tuần có commit | ≥ 90% trong 15 tuần của kỳ (tuần 7 ngày, tính từ 10/09/2026), theo lịch sử Git | 9/10 tuần đã qua (tuần 01–07/10 không có commit) |
| Pull Request có review | **Điều chỉnh** (Rubric: có người review): ≥ 90% commit trên main đi qua Pull Request (yêu cầu gộp mã mới, được xem lại trước khi gộp); người xem lại (review) là sinh viên (đề tài 1 người), chỉ gộp khi 6 bước kiểm tra tự động (CI) đều đạt và đã đọc kết quả SonarQube | 91,8% (135/147 commit); 100% từ 10/10/2026 |
| Secret, khóa API bị lộ | 0, theo công cụ gitleaks dò mật khẩu, khóa bí mật trong toàn bộ lịch sử mã nguồn trên CI | 0 |
| ***TC2.5. Kiểm thử phần mềm*** |  |  |
| Độ phủ dòng lệnh (tỷ lệ dòng mã được test chạy qua) | ≥ 70% ở từng phần, theo báo cáo của CI: backend (JaCoCo, mọi mã Java), học máy (pytest-cov, mọi mã trừ thư mục test), giao diện (Vitest, thư mục src) | Backend 93,1% (tầng service 95,3%); học máy 97%; giao diện 86,4% |
| Test case tự động hóa | ≥ 70% số test case (ca kiểm thử) trong kế hoạch kiểm thử (tệp TEST_PLAN_AND_CASES) được tự động hóa | 69/77 (89,6%) |
| Test đạt ở lần CI cuối | 100% | 100%: backend 212, học máy 211, giao diện 399, đầu cuối 6 |
| Lỗi Critical, Blocker còn mở | 0, theo GitHub Issues (nơi ghi lỗi của dự án) | 0; 60 lỗi đã ghi nhận đều đã đóng |
| Số tầng kiểm thử | ≥ 4 tầng, từ kiểm tra từng phần nhỏ của mã đến cả luồng thao tác như người dùng | 4: đơn vị, tích hợp, API, đầu cuối |
| ***TC2.6. CI/CD và vận hành*** |  |  |
| Số chặng pipeline | ≥ 6 chặng trong chuỗi kiểm tra tự động, theo tệp cấu hình CI (.github/workflows/ci.yml) | 7 chặng (job), gồm cả triển khai |
| Tỷ lệ build xanh (lần chạy CI đạt) | ≥ 90% số lần chạy CI đã xong (không tính lần bị hủy vì có bản mới hơn) | 94,6% (210/222 lần, từ 11/10/2026) |
| Số lần triển khai tự động | ≥ 10 lần tự động đưa bản mới lên website chạy thử thành công (chặng Deploy staging) | 66 lần (22/10–17/11/2026) |
| Thời gian từ commit đến staging | **Điều chỉnh** (Rubric: ≤ 15 phút): p95 ≤ 15 phút, tức 95% số lần triển khai xong trong 15 phút. Tính từ lúc commit lên main đến lúc triển khai xong và website chạy thử báo hoạt động bình thường (UP); CI chạy trên máy ảo Ubuntu của GitHub Actions, website trên máy chủ Azure 2 nhân xử lý ảo (vCPU), 4 GB bộ nhớ | p95 10,5 phút, trung vị 5,5 phút; 65/66 lần ≤ 15 phút |
| Giám sát, cảnh báo | Backend, dịch vụ học máy tự báo tình trạng (health check); dịch vụ UptimeRobot kiểm tra website 5 phút/lần, gửi email khi lỗi, có trang trạng thái công khai | Đang chạy |
| ***TC2.7. Thực nghiệm người dùng*** |  |  |
| Người dùng thật, tỷ lệ hoàn thành tác vụ, SUS (điểm dễ dùng), vòng cải tiến | **Điều chỉnh**: không thực hiện; thay bằng kiểm chứng mô hình trên dữ liệu mua hàng thật H&M (K1, K2) và 6 kịch bản kiểm thử đầu cuối tự động (Playwright: máy tự mở trình duyệt, thao tác như người dùng) | Không thực hiện; theo quy tắc G7 của Rubric, TC2.7 tối đa Mức 1 |

**VI. CAM KẾT**

Sinh viên cam kết giữ đủ các chức năng tại Mục III và các ngưỡng tại Mục IV, Mục V đến khi nghiệm thu, và làm xong các việc còn lại dưới đây trước 23/12/2026; mọi thay đổi phạm vi sau khi ký đều phải được giảng viên hướng dẫn đồng ý bằng văn bản.

**Việc còn lại đến 23/12/2026:**

- Giữ các kết quả ở Mục III–V luôn đạt: mọi thay đổi vẫn qua Pull Request và CI, chỉ sửa lỗi và cải thiện, không mở rộng phạm vi; tuần nào cũng có commit.
- Đo lại số liệu ở Mục IV, Mục V trên bản mã nguồn cuối cùng (commit cuối) trước buổi bảo vệ.
- Hoàn thiện báo cáo, nhật ký sử dụng AI, slide và video trình bày theo hướng dẫn của Khoa.

**Bằng chứng nghiệm thu:**

- Trình diễn trực tiếp 21 chức năng trên website chạy thử.
- Kết quả CI ở commit cuối (test tự động gồm K4, K6, K7; độ phủ; lint; gitleaks) và SonarQube Cloud.
- Tệp kết quả trong mã nguồn: data/hm/ket-qua-toan-bo.md (K1, K2, K5); perf/README.md (K3, K8); submission_docs/TEST_PLAN_AND_CASES.MD (test case, K5 trên dữ liệu mô phỏng).
- Lịch sử Pull Request, CI, triển khai và GitHub Issues của dự án.

| XÁC NHẬN CỦA GIẢNG VIÊN HƯỚNG DẪN | SINH VIÊN THỰC HIỆN |
|---|---|
| (Ký và ghi rõ họ tên)<br><br><br><br>**ThS. Nguyễn Minh Đạo** | (Ký và ghi rõ họ tên)<br><br><br><br>**Đoàn Ngọc Mạnh** |

**KẾT LUẬN RÀ SOÁT CỦA BỘ MÔN**

☐ ĐẠT ☐ KHÔNG ĐẠT

Ý kiến: ..........................................................................................................................

..........................................................................................................................................

**ĐẠI DIỆN BỘ MÔN** (Ký và ghi rõ họ tên): ..............................
