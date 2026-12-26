# TEST_PLAN_AND_CASES: KẾ HOẠCH KIỂM THỬ VÀ CA KIỂM THỬ

> Phục vụ TC2.5 (rubric G5).
>
> **Cập nhật:** 06/11/2026, đối chiếu với nhánh `main` tại commit `c415b14` (merge PR #135); số test, số lần deploy, số lỗi (Mục 2, 5, 8.1, 8.4) cập nhật 17/12/2026 theo commit `d24d944` (merge PR #216), cùng lúc với `quality_reports/` và `project_history/`. Ngày 23/12/2026 thêm dữ liệu kiểm thử, kết quả mong đợi và trạng thái cho từng ca ở Mục 6 (theo lần chạy CI số 371, commit `715cd71`).
>
> **Nguồn:**
> - mã test trong repository;
> - log GitHub Actions của lần chạy CI trên commit đó;
> - GitHub Issues (nhãn `bug`);
> - `perf/README.md` (đo tải, Lighthouse);
> - `docs/dac-ta-yeu-cau.md` (user story, tiêu chí chấp nhận, business rule).
>
> Mọi số liệu trong file kiểm tra lại được bằng cách chạy lệnh ở Mục 3.

## 1. Phạm vi và mục tiêu

**Đối tượng kiểm thử:** 3 service của hệ thống:
- `backend` (Spring Boot);
- `frontend` (React);
- `ml-service` (FastAPI: gợi ý, phân nhóm, hàng đợi tính lại).

Phạm vi nghiệp vụ là 26 user story trong đặc tả: 22 story gốc và US-23 đến US-26 bổ sung sau (trang hiệu quả gợi ý, hồ sơ cá nhân và quên mật khẩu là phần mở rộng của US-13, US-04, US-05). Cùng với đó là các business rule BR-01 đến BR-49 (BR-46 đã bỏ cùng thử nghiệm A/B ngày 16/11/2026).

**Ngoài phạm vi:**
- Cổng VNPay thật: chỉ dùng sandbox.
- Thiết bị di động thật và trình duyệt ngoài Chromium.
- Đợt thực nghiệm với người dùng thật (SUS) và thử nghiệm A/B trên khách thật: chưa thực hiện, xem Mục 9.

**Mục tiêu:**
1. Mỗi tiêu chí chấp nhận (AC) quan trọng của các user story có ít nhất 1 test tự động. Bảng truy vết ở Mục 6 có đủ ca dương (+), ca âm (−) và ca biên (B).
2. 100% test pass trên CI trước khi merge vào `main`. Không merge khi còn job đỏ.
3. Không còn lỗi mức Critical đang mở khi nộp; mọi lỗi tìm được đều có issue và test hồi quy.
4. Các chỉ tiêu phi chức năng ở Bảng 3.9 của báo cáo (P95, khả năng truy cập) được đo, có số liệu.

## 2. Chiến lược: 4 tầng tự động và kiểm thử phi chức năng

Số liệu tính trên commit `c415b14`, ngày 06/11/2026. Ngày 16/11/2026 bỏ thử nghiệm A/B nên đã trừ các test của nó: 3 lớp backend (`AbTestIntegrationTest`, `AbTestServiceTest`, `TwoProportionTestTest`, 8 phương thức) và 10 test Vitest.

| Tầng | Công cụ | Vị trí mã test | Kiểm tra gì | Số test |
|---|---|---|---|---|
| **Unit** | JUnit 5, Mockito | `backend/src/test/.../service`, `security`, `entity`, `dto`, `repository`, `client` | Quy tắc thuần, không cần CSDL, ví dụ: <br>• khóa đăng nhập 5 lần / 15 phút; <br>• JWT; <br>• so khớp biến thể không dấu; <br>• gợi ý ưu đãi theo nhóm khách | 10 lớp |
| | pytest | `ml-service/tests/test_recommendation_model.py`, `test_segmentation_model.py`, `test_segmentation_features.py`, `test_gender.py`, `test_build_tiki_catalog.py`, `test_build_hm_catalog.py`, `test_simulation.py` | • Vector sản phẩm, điểm gợi ý, ưu tiên tương tác gần đây <br>• K-Means, chọn K, đặt tên nhóm <br>• Dựng danh mục mẫu, dữ liệu mô phỏng | 84 |
| | Vitest + React Testing Library + jsdom | `frontend/tests/` (components, hooks, context, services, pages) | Từng trang và component với API giả: <br>• hiển thị, thông báo lỗi <br>• chuyển trang theo quyền <br>• giỏ hàng của khách vãng lai, lưu token | 399 (53 file) |
| **Integration** | Spring Boot Test + MySQL 8.4 thật (CSDL riêng `fashionshop_test`) | `backend/src/test/.../controller/*IntegrationTest.java` | Đi trọn controller, service, repository và CSDL, kể cả: <br>• khóa dòng (`SELECT … FOR UPDATE`) <br>• giao dịch và thử lại khi deadlock <br>• Flyway migration | 18 lớp |
| | pytest + MySQL thật (CSDL `fashionshop_mltest`, dựng lại từ các file migration của backend) | `ml-service/tests/test_recommendation_db.py`, `test_segmentation_db.py`, `test_recompute_worker.py`, `test_recompute_queue.py` | Tiến trình lấy việc từ `recompute_request`: <br>• ghi gợi ý và nhóm trong cùng giao dịch <br>• thử lại khi lỗi <br>• khóa 1 tiến trình mỗi CSDL <br>• việc hằng đêm | 45 |
| **API** | MockMvc gọi REST API có JWT thật | cùng các lớp `*IntegrationTest` ở trên | • Mã trạng thái HTTP <br>• định dạng lỗi ProblemDetail <br>• phân quyền: không token trả 401, sai vai trò trả 403 <br>• kiểm tra dữ liệu đầu vào trả 400, xung đột trả 409 | (tính trong Integration) |
| | Postman | `docs/postman/fashion-shop.postman_collection.json` | Chạy tay khi phát triển, các API chia theo nhóm (công khai, khách hàng, admin, nội bộ ml-service) | thủ công |
| | pytest + TestClient | `ml-service/tests/test_health.py`, `test_recommendation_db.py::test_*_api` | API nội bộ của ml-service | (tính ở trên) |
| **E2E** | Playwright (Chromium thật) trên cả cụm Docker Compose 4 container, kèm hộp thư thử Mailpit | `frontend/e2e/*.spec.js` | 9 luồng chính qua giao diện thật: <br>• đăng ký, đăng nhập <br>• gộp giỏ khi đăng nhập <br>• đặt đơn COD <br>• admin chuyển trạng thái đơn <br>• khảo sát rẽ nhánh (câu chi tiết quần áo) và gợi ý đúng loại <br>• admin tạo mã giảm giá, khách dùng, hủy đơn trả lượt <br>• đánh giá sau khi nhận hàng <br>• yêu thích trước khi đăng nhập <br>• quên mật khẩu qua email | 11 |

**Tổng số test** (CI trên `main`, commit `5db77d6`, 27/12/2026):
- Backend: 241 lần chạy JUnit.
- ml-service: 244 test.
- Frontend: 435 test Vitest (59 file) và 11 test E2E.

Bảng trên mô tả cách chia tầng; số trong cột "Số test" là số đếm ngày 06/11/2026 (sau khi trừ test A/B), từ đó mỗi PR thêm test cho phần mình sửa.

**Kiểm thử phi chức năng:**

| Loại | Cách làm | Ở đâu |
|---|---|---|
| Hiệu năng (P95, 50 người đồng thời) | Script `perf/tai-dong-thoi.mjs` tạo 50 khách ảo, đo P95 theo 4 nhóm thao tác | `perf/README.md` |
| Khả năng truy cập (KPI K8) | Lighthouse Accessibility trên 6 trang | `perf/lighthouse-truy-cap.mjs` |
| Thời gian tính lại gợi ý khi có 100.000 khách | Đo thời gian xử lý mỗi khách rồi nhân lên, so với yêu cầu < 30 phút | issue #58, PR #60 |
| Bảo mật | Theo 3 hướng: <br>• gitleaks quét toàn bộ lịch sử Git ở mỗi PR <br>• SonarQube Cloud phân tích tĩnh (bảo mật, độ tin cậy, mã trùng) <br>• test phân quyền và chống dò mật khẩu (Mục 6) | CI |
| Chất lượng mô hình học máy | Đánh giá ngoại tuyến: giấu đơn cuối của mỗi khách, đo tỷ lệ trúng, Precision, Recall, NDCG ở 10 gợi ý đầu. Phân nhóm đo bằng Silhouette và ARI | `ml-service`: `python -m app.recommendation.evaluate`, `python -m app.segmentation.evaluate` |

## 3. Môi trường và cách chạy

| Môi trường | Dùng cho | Ghi chú |
|---|---|---|
| CI (GitHub Actions, `ubuntu-latest`) | Mọi tầng tự động | Mỗi job có MySQL 8.4 tạm. Job "Docker images" dựng 3 image, chạy cả cụm bằng `docker compose up -d --wait`, rồi chạy Playwright |
| Máy phát triển | Chạy test trước khi mở PR, đo tải, Lighthouse | Backend dùng CSDL riêng `fashionshop_test`, ml-service dùng `fashionshop_mltest`, không đụng dữ liệu dev |
| Staging (Azure, `https://fashionshop-staging.eastasia.cloudapp.azure.com`) | Kiểm thử thủ công (Mục 7), thanh toán VNPay sandbox thật | Deploy tự động sau mỗi commit vào `main`, kiểm tra health trả UP |

**Dữ liệu test:**
- Mỗi test integration tự tạo dữ liệu và tự xóa sau khi chạy.
- Test E2E tạo khách mới có đuôi `@e2e.test` qua REST API.
- Đánh giá học máy dùng dữ liệu mô phỏng với seed 2026, 2027, 2028 (`python -m app.simulation`).

**Lệnh chạy** (giống trong CI):

```
cd backend   && ./mvnw verify            # build + test + Checkstyle + JaCoCo (cần MySQL)
cd frontend  && npm run test:coverage    # Vitest + độ phủ
cd frontend  && npm run test:e2e         # Playwright, cần cả cụm đang chạy
cd ml-service && uv run pytest           # pytest + pytest-cov (cần MySQL)
node perf/tai-dong-thoi.mjs --users 50 --duration 180
```

## 4. Tiêu chí bắt đầu và kết thúc

| Mốc | Tiêu chí |
|---|---|
| Bắt đầu kiểm thử một thay đổi | • Có nhánh và PR riêng. <br>• Code đã qua bộ định dạng và lint: Spotless/Checkstyle, Prettier/ESLint, Ruff. <br>• Mọi API mới đã có trong Postman collection. |
| Được merge một PR | • Đủ 6 job CI bắt buộc xanh: Backend, Frontend, ML service, Docker images, SonarQube Cloud, gitleaks. <br>• SonarQube 0 issue mới. <br>• Cổng chất lượng SonarQube đạt (độ phủ code mới ≥ 80%, trùng lặp ≤ 3%, không lỗi mới): từ 27/12/2026 không đạt là job đỏ, không merge được. <br>• Lỗi tìm được trong PR đã có issue. |
| Hoàn tất một lỗi | • Issue mở theo mẫu "Báo lỗi" (mức độ, thành phần, ai phát hiện). <br>• PR sửa ghi `Fixes #n`. <br>• Có test hồi quy tái hiện lỗi, trừ lỗi cấu hình hay hạ tầng không viết test được. Các lỗi này ghi cách kiểm tra tay trong issue. |
| Kết thúc kiểm thử trước khi nộp | • 100% test pass trên `main`. <br>• Không còn issue lỗi đang mở. <br>• Không có lỗi Critical. <br>• P95 và Lighthouse đạt chỉ tiêu. <br>• Các ca thủ công ở Mục 7 đã chạy lại trên bản cuối. |

## 5. Quản lý lỗi

**Công cụ:** GitHub Issues của repository làm bug tracker, nhãn `bug`, theo mẫu `.github/ISSUE_TEMPLATE/bao-loi.yml`. Mẫu có các trường: mô tả, mức độ, thành phần, ai phát hiện, cách sửa.

**Danh sách lỗi:** https://github.com/ngocmanhnct/fashion-recommender-shop/issues?q=label%3Abug

**Số liệu đến 17/12/2026:** có 64 issue lỗi (#25 đến #205), **đã đóng cả 64**. Danh sách đầy đủ kèm mức độ, thành phần, nguyên nhân ở `project_history/bug_tracker.json`.

Theo mức độ ghi trong issue:

| Mức độ | Số issue |
|---|---:|
| Critical (#94: gửi song song nhiều lần đăng nhập sai vượt được giới hạn 5 lần, đã sửa ở PR #107 kèm test `LoginAttemptServiceTest.parallelAttemptsCannotTryMoreThanFivePasswords`) | 1 |
| Major hoặc Cao | 19 |
| Trung bình | 3 |
| Minor hoặc Thấp | 38 |
| Trivial | 3 |

**Nguồn phát hiện:**
- SonarQube Cloud;
- CI: test đỏ, test E2E bắt được issue #63;
- tự test và dùng thử;
- buổi tổng duyệt 01–03/11: issue #93–#106;
- GVHD khi xem demo: issue #65.

Phân tích nguyên nhân các lỗi do AI sinh ra nằm ở `AI_LOG.MD` Mục 2.

## 6. Ca kiểm thử và bảng truy vết tới tiêu chí chấp nhận

**Quy ước:**
- Cột "Loại": **+** là ca dương (luồng đúng), **−** là ca âm (đầu vào sai, sai quyền, vi phạm quy tắc), **B** là ca biên (đúng ngưỡng).
- Cột "Tầng": U = unit, I = integration và API (MockMvc), F = test giao diện Vitest, E = E2E.

**Tên test:**
- Backend ghi `Lớp.phươngThức`, lớp nằm trong `backend/src/test/java/com/manhdn/fashionshop/`.
- ml-service ghi `file::hàm`, file nằm trong `ml-service/tests/`.
- Frontend ghi tên file trong `frontend/tests/` hoặc `frontend/e2e/`.

**Dữ liệu và trạng thái:**
- Cột "Dữ liệu kiểm thử" và "Kết quả mong đợi" tóm tắt các giá trị chính trong mã test; giá trị đầy đủ nằm trong chính test đó.
- Cột "Trạng thái" theo lần chạy CI số 371 ngày 22/12/2026, commit `715cd71`: 69 ca đang dùng đều **Pass**. Mã TC-51 đã bỏ.
- Log: <https://github.com/ngocmanhnct/fashion-recommender-shop/actions/runs/50897790580>

### 6.1 Duyệt và tìm sản phẩm (US-01, US-02, US-03)

| Mã | US / BR | Kịch bản và tiêu chí chấp nhận | Loại | Tầng | Dữ liệu kiểm thử | Kết quả mong đợi | Tự động hóa | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| TC-01 | US-01 | Khách chưa đăng nhập xem được sản phẩm đang bán; sản phẩm đã xóa mềm bị ẩn | + / − | I | 2 sản phẩm đang bán (1 hết hàng) và 1 sản phẩm đã xóa mềm; tìm "zorvak", không đăng nhập | Trả đúng 2 sản phẩm đang bán, giá từ 120.000đ đến 150.000đ; mở sản phẩm đã xóa thì 404 | Có: `ProductCatalogIntegrationTest.anonymousSeesProductsForSaleAndDeletedOnesAreHidden` | Pass |
| TC-02 | US-01 | Lọc theo danh mục, thương hiệu, khoảng giá; sắp xếp theo bán chạy, mới nhất, giá; phân trang | + | I, F | 3 sản phẩm thuộc 2 danh mục, giá 100.000đ đến 500.000đ, lọc giá 250.000đ–400.000đ; 5 sản phẩm để sắp xếp, 1 đơn đang chờ mua 5 món, 1 đơn đã hủy mua 9 món; 3 sản phẩm chia trang 2 | Lọc giá ra đúng 1 sản phẩm; bán chạy xếp sản phẩm bán 5 món lên đầu, đơn hủy không tính; trang thứ hai còn 1 sản phẩm | Có: `ProductCatalogIntegrationTest.filtersByCategoryBrandAndVariantPriceRange`, `.sortsByPopularityNewestAndPrice`, `.pagesTheResults`; `pages/ProductsPage.test.jsx` | Pass |
| TC-03 | US-01 | Tham số lọc sai (trang âm, giá ngược) trả 400 | − | I | Giá từ 500 đến 100, giá −1, 0 và 6 sao, cỡ trang 0 và 49, trang −1 và 10001, từ khóa 101 ký tự, `sort=FOO` | Mỗi trường hợp trả 400 kèm thông báo tiếng Việt nêu đúng lỗi | Có: `ProductCatalogIntegrationTest.invalidParametersGive400` | Pass |
| TC-04 | US-02 | Từ khóa khớp đầu từ, không phân biệt hoa thường và dấu ("giay" khớp "Giày", "áo" không khớp "Cao") | + / B | I, U | "áo morvide", "AO MORVIDE", "sneak morvide", "hun morvide"; "quilmex fendrix" (tên danh mục và thương hiệu) | Ba từ khóa đầu ra đúng sản phẩm; "hun" không khớp "thun" nên ra 0; mọi từ phải khớp tên, danh mục hoặc thương hiệu | Có: `ProductCatalogIntegrationTest.keywordIgnoresCaseAndAccentsButOnlyMatchesWordStarts`, `.keywordMustMatchEveryTokenInNameCategoryOrBrand`; `ProductSpecificationsTest.*` | Pass |
| TC-05 | US-02 | Ký tự `%` và `_` trong từ khóa không thành ký tự đại diện; chữ tách dấu (NFD) vẫn tìm ra | − / B | I | Từ khóa "%", "_", "100% plexor"; tên sản phẩm lưu từ chữ tách dấu "Dép Đúc Liền Nolvex" | "%" và "_" ra 0 sản phẩm; "100% plexor" ra đúng 1; tìm "đúc liền" và "duc lien" đều ra sản phẩm | Có: `ProductCatalogIntegrationTest.percentAndUnderscoreAreNotWildcards`, `.decomposedVietnameseNamesAreStoredComposedSoKeywordsMatchThem` | Pass |
| TC-06 | US-02 | Gợi ý tìm kiếm ưu tiên sản phẩm khớp nhiều từ, bỏ sản phẩm hết hàng; không có thì lấp bằng bán chạy | + | I | Gõ "trelvo kandor khongcotu" với 4 sản phẩm, 1 hết hàng; từ khóa không khớp, rỗng và "%%" | Sản phẩm khớp 2 từ đứng đầu, không có sản phẩm hết hàng; không khớp thì trả 4 sản phẩm bán chạy còn hàng | Có: `ProductCatalogIntegrationTest.suggestionsPreferProductsMatchingMoreTokensAndSkipSoldOutOnes`, `.suggestionsFallBackToInStockBestSellers` | Pass |
| TC-07 | US-03, BR-19 | Ghi lượt xem chỉ cho khách đã đăng nhập; không token trả 401, admin trả 403 | + / − | I | Gửi lượt xem không token, bằng token admin và bằng token khách | Lần lượt 401, 403, 204; khách có 1 lượt xem và 1 yêu cầu tính lại đến hạn sau khoảng 30 giây | Có: `ProductCatalogIntegrationTest.recordingViewsNeedsCustomerRole`; `ProductViewIntegrationTest.viewIsLoggedAndRequestsRecomputeInThirtySecondsUtc` | Pass |
| TC-08 | BR-19 | Sản phẩm thứ 5 khác nhau trong 30 ngày là ngưỡng "hành động rõ ý"; xem lại không tính; lượt xem quá 30 ngày không tính | B | I | Khách xem 4 sản phẩm khác nhau, rồi xem lại 1 sản phẩm, rồi xem sản phẩm thứ 5; 4 lượt xem cũ 31 ngày cộng 1 lượt mới | Lượt đạt 5 sản phẩm khác nhau đến hạn sau 3 giây; xem lại hoặc lượt quá 30 ngày vẫn chờ 30 giây | Có: `ProductViewIntegrationTest.fifthDistinctProductInThirtyDaysIsAStrongAction`, `.repeatViewNeverCountsAsReachingTheThreshold`, `.viewsOlderThanThirtyDaysAreNotCounted` | Pass |
| TC-09 | US-03 | Sản phẩm đã xóa hoặc không tồn tại trả 404 và không ghi gì | − | I | Mã sản phẩm đã xóa mềm; mã tài khoản không tồn tại | 404 kèm "Không tìm thấy sản phẩm" hoặc "Không tìm thấy tài khoản"; 0 lượt xem, 0 yêu cầu được ghi | Có: `ProductViewIntegrationTest.deletedProductOrMissingAccountGives404AndWritesNothing` | Pass |
| TC-10 | US-03 | Trang chi tiết: chọn phân loại, ảnh minh họa theo danh mục, nút thêm giỏ | + | F | Sản phẩm có 2 tầng phân loại, sản phẩm không có ảnh riêng, sản phẩm hết hàng, mã sản phẩm sai | Chọn đủ phân loại thì hiện giá, tồn kho và thêm đúng biến thể; thiếu ảnh thì dùng ảnh danh mục; hết hàng không có nút thêm | Có: `pages/ProductDetailPage.test.jsx`, `components/ProductImage.test.jsx`, `services/variantSelection.test.js`, `services/categoryPhotos.test.js` | Pass |

### 6.2 Tài khoản (US-04, US-05)

| Mã | US / BR | Kịch bản và tiêu chí chấp nhận | Loại | Tầng | Dữ liệu kiểm thử | Kết quả mong đợi | Tự động hóa | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| TC-11 | US-04, BR-04 | Đăng ký tạo tài khoản Khách hàng và trả token; trường `role` client gửi lên bị bỏ qua | + / − | I, U | Email `dangky@x.vn`, mật khẩu `matkhau1`; yêu cầu có kèm `"role":"ADMIN"`; email "  A@X.vn " | 201 và token hạn 86.400 giây; vai trò luôn là CUSTOMER; email lưu thành `a@x.vn`, mật khẩu lưu dạng băm BCrypt | Có: `AuthControllerIntegrationTest.registerCreatesCustomerAndReturnsToken`, `.roleSentByClientIsIgnored`; `AuthServiceTest.registerCreatesCustomerWithNormalizedEmailAndHashedPassword` | Pass |
| TC-12 | US-04, BR-02 | Mật khẩu yếu, email sai định dạng trả 400 | − | I, F | Email `khong-phai-email`, mật khẩu `chicochu` (không có chữ số) | 400, có lỗi ở cả 2 trường; mật khẩu báo "phải có ít nhất 1 chữ cái và 1 chữ số" | Có: `AuthControllerIntegrationTest.weakPasswordAndBadEmailAreRejected`; `pages/AuthPages.test.jsx` | Pass |
| TC-13 | US-04, BR-01 | Email trùng (không phân biệt hoa thường) bị từ chối, kể cả khi 2 yêu cầu đến cùng lúc (ràng buộc UNIQUE) | − | I, U | Đăng ký `trung@x.vn` rồi `TRUNG@x.vn`; giả lập lỗi UNIQUE khi lưu | 409 "Email đã được sử dụng cho một tài khoản khác"; lỗi UNIQUE cũng thành lỗi trùng email | Có: `AuthControllerIntegrationTest.duplicateEmailIsRejectedCaseInsensitive`; `AuthServiceTest.registerTurnsUniqueViolationIntoEmailExists` | Pass |
| TC-14 | US-05 | Đăng nhập trả token mở được `/api/auth/me`; sai mật khẩu và email không tồn tại báo giống nhau | + / − | I, E | Tài khoản đúng mật khẩu; đúng email sai mật khẩu; email không tồn tại | 200 kèm token mở được `/api/auth/me`; 2 trường hợp sai đều 401 "Email hoặc mật khẩu không đúng" | Có: `AuthControllerIntegrationTest.loginReturnsTokenThatOpensMe`, `.wrongPasswordAndUnknownEmailLookTheSame`; `e2e/auth.spec.js` (2 ca) | Pass |
| TC-15 | US-05 | Sai 4 lần chưa khóa; sai lần thứ 5 trong 15 phút thì khóa, kể cả mật khẩu đúng; hết 15 phút thì mở | B | U, I | Sai mật khẩu 4 lần, 5 lần; đồng hồ giả tăng 15 phút | 4 lần chưa khóa; sau lần thứ 5 mật khẩu đúng cũng trả 429 kèm `Retry-After`; đủ 15 phút thì đăng nhập lại được | Có: `LoginAttemptServiceTest.fourFailuresDoNotLock`, `.fifthFailureWithinWindowLocks`, `.lockExpiresAfterFifteenMinutes`; `AuthControllerIntegrationTest.fiveFailuresLockEvenTheCorrectPassword` | Pass |
| TC-16 | US-05 (Critical #94) | Gửi song song nhiều lần sai cũng không thử được quá 5 mật khẩu | − / B | U | 5 lần thử giữ chỗ cùng lúc cho 1 email, sau đó thử lần thứ 6 | Lần thứ 6 bị chặn; 1 lần thử được trả chỗ thì mới thử tiếp được | Có: `LoginAttemptServiceTest.parallelAttemptsCannotTryMoreThanFivePasswords` | Pass |
| TC-17 | Bảo mật | Không token hoặc token sai trả 401; API admin trả 403 cho khách; `/actuator/health` công khai | − | I, U | Không token, token `khong.phai.token`, token cũ 25 giờ, token ký bằng khóa khác, khóa ký dưới 32 byte | Không token hoặc token sai trả 401; khách gọi API admin trả 403, admin trả 200; khóa ngắn thì backend không khởi động; `/actuator/health` trả 200 | Có: `AuthControllerIntegrationTest.requestsWithoutValidTokenGet401`, `.adminApiIsForbiddenForCustomerAndOpenForAdmin`, `.healthStaysPublic`; `JwtServiceTest.expiredTokenIsRejected`, `.tokenSignedWithOtherKeyIsRejected`, `.secretShorterThan32BytesIsRefused` | Pass |
| TC-18 | US-04, BR-48 | Sửa hồ sơ; giá trị sai bị từ chối; mật khẩu có dấu quá 72 byte trả 400 (không phải 500) | + / − / B | I, F | Họ tên "  Trần Thị B  ", ngày sinh 2999-01-01, mật khẩu mới 5 ký tự, mật khẩu 31 ký tự có dấu dài 91 byte, sai mật khẩu hiện tại 5 lần | Họ tên được bỏ khoảng trắng; giá trị sai trả 400 đúng trường; sau 5 lần sai trả 429; đổi xong chỉ mật khẩu mới đăng nhập được | Có: `AccountIntegrationTest.customerUpdatesProfileAndInvalidValuesAreRejected`, `.changePasswordNeedsCurrentPasswordAndLocksAfterFiveWrongTries`; `pages/ProfilePage.test.jsx` | Pass |
| TC-19 | US-05, BR-47 | Quên mật khẩu: gửi liên kết dùng 1 lần, CSDL chỉ lưu mã băm; email lạ nhận cùng câu trả lời; gửi lại bị giới hạn | + / − | I, F | Xin liên kết cho email có tài khoản và email lạ; xin 2 lần liền; dùng lại liên kết đã dùng | Đều trả 202; email lạ không gửi thư; 2 lần liền chỉ gửi 1 thư; CSDL chỉ có mã SHA-256; dùng lại liên kết trả 400 | Có: `AccountIntegrationTest.forgotPasswordEmailsSingleUseLinkAndStoresOnlyItsHash`, `.unknownEmailGetsSameAnswerAndResendIsLimited`; `pages/PasswordResetPages.test.jsx` | Pass |
| TC-20 | US-05, BR-47 | Liên kết hết hạn 30 phút hoặc cũ hơn lần đổi mật khẩu bị từ chối; đặt lại mở khóa đăng nhập | − / B | I | Liên kết đã qua hạn; liên kết xin trước khi đổi mật khẩu; tài khoản đang bị khóa vì sai 5 lần | 2 liên kết đầu trả 400; tài khoản bị khóa đặt lại mật khẩu xong thì đăng nhập được ngay | Có: `AccountIntegrationTest.expiredLinkAndLinksOlderThanAPasswordChangeAreRejected`, `.resetUnlocksLoginLockedByWrongPasswords` | Pass |
| TC-21 | US-05 | Token hết hạn hoặc đăng xuất ở tab khác thì giao diện đăng xuất; trang cần quyền chuyển tới đăng nhập | − | F, E | Token quá hạn trong trình duyệt, tab khác đăng xuất, API trả 401, khách mở trang đơn hàng khi chưa đăng nhập | Giao diện đăng xuất và xóa token; chuyển tới `/login` và nhớ trang đang muốn vào | Có: `context/AuthProvider.test.jsx`, `components/RequireRole.test.jsx`, `services/tokenStorage.test.js`; `e2e/auth.spec.js` (khách chưa đăng nhập vào trang đơn hàng) | Pass |

### 6.3 Giỏ hàng (US-06, US-07, US-08)

| Mã | US / BR | Kịch bản và tiêu chí chấp nhận | Loại | Tầng | Dữ liệu kiểm thử | Kết quả mong đợi | Tự động hóa | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| TC-22 | US-06 | Thêm cùng biến thể 2 lần thì cộng số lượng, ghi sự kiện và yêu cầu tính lại gợi ý | + | I | Biến thể giá 150.000đ, tồn kho 5; thêm 2 rồi thêm 1 | Giỏ có 1 dòng, số lượng 3, tạm tính 450.000đ; 2 sự kiện ADD_TO_CART; 1 yêu cầu tính lại đến hạn trong 3 giây | Có: `CartIntegrationTest.addingSameVariantTwiceSumsQuantityLogsEventAndRequestsRecompute` | Pass |
| TC-23 | US-06, BR-08 | Thêm nhiều hơn tồn kho, hết hàng hoặc sản phẩm đã xóa bị từ chối | − / B | I, F | Tồn kho 3, giỏ đã có 2, thêm 2; biến thể tồn kho 0; sản phẩm đã xóa; số lượng 0 và 100 | 409 "Chỉ còn 3 sản phẩm, giỏ hàng đã có 2"; hết hàng 409; đã xóa 404; số lượng sai 400; giỏ vẫn là 2 | Có: `CartIntegrationTest.addingMoreThanStockOrOutOfStockOrDeletedIsRejected`; `components/AddToCart.test.jsx`, `components/QuantityStepper.test.jsx` | Pass |
| TC-24 | US-07, BR-11 | Đọc giỏ tự loại dòng ngừng bán hoặc hết hàng, giảm dòng vượt tồn kho, có thông báo | + / − | I, F | Giỏ 4 dòng, sau đó 1 dòng hết hàng, 1 dòng ngừng bán, 1 dòng tồn kho giảm từ 5 xuống 2 (đang chọn 4) | Còn 2 dòng, dòng vượt tồn kho giảm còn 2, tạm tính 210.000đ, 3 thông báo; đọc lại lần hai không còn thông báo | Có: `CartIntegrationTest.readingCartRemovesUnavailableLinesAndReducesQuantityWithNotices`, `.updateAndRemoveLine`; `pages/CartPage.test.jsx` | Pass |
| TC-25 | US-06, BR-06, BR-07 | Giỏ khách vãng lai lưu ở trình duyệt; khi đăng nhập thì gộp vào giỏ tài khoản, cộng dồn tối đa bằng tồn kho | + / B | I, F, E | Giỏ tài khoản có 3, giỏ trình duyệt có 4 cùng biến thể, tồn kho 5; thêm 1 dòng mới, 1 dòng hết hàng, 1 mã không tồn tại | Dòng trùng thành 5 (bằng tồn kho), dòng mới giữ 2, 3 thông báo; xem trước giỏ khách vãng lai không ghi vào CSDL | Có: `CartIntegrationTest.mergeSumsSameVariantCapsAtStockAndSkipsUnavailable`, `.previewIsPublicAndWritesNothing`; `context/CartProvider.test.jsx`, `services/guestCart.test.js`; `e2e/cart.spec.js` | Pass |
| TC-26 | US-08 | Giỏ trên server chỉ cho khách đã đăng nhập; bấm mua khi chưa đăng nhập thì chuyển tới đăng nhập | − | I, E | Gọi `/api/cart` không token và bằng token admin; bấm Mua hàng khi chưa đăng nhập | 401 và 403; trình duyệt chuyển tới trang đăng nhập, đăng nhập xong giỏ được gộp | Có: `CartIntegrationTest.cartNeedsCustomerToken`; `e2e/cart.spec.js` | Pass |
| TC-27 | US-07, BR-49 | "Thường được mua cùng": giữ thứ tự của ml-service, bỏ sản phẩm đang trong giỏ hoặc hết hàng; ml-service tắt thì đếm đơn chung, không lấp bán chạy; cần 1 đến 50 sản phẩm | + / − / B | I | Giỏ 2 sản phẩm, ml-service trả 3 gợi ý (1 đang trong giỏ, 1 hết hàng); ml-service tắt với 3 đơn mua chung, 1 đơn đã hủy; 0 và 51 mã sản phẩm | Còn đúng 1 gợi ý; khi tắt thì xếp theo số đơn chung (2 rồi 1), bỏ đơn hủy, không thêm hàng bán chạy; 0 hoặc 51 mã trả 400 | Có: `RecommendationIntegrationTest.boughtTogetherKeepsMlOrderAndSkipsCartAndSoldOutProducts`, `.withoutMlServiceBoughtTogetherCountsSharedOrdersAndDoesNotFill`, `.boughtTogetherNeedsOneToFiftyProducts` | Pass |

### 6.4 Đặt hàng và thanh toán (US-09, US-10, US-11, US-20)

| Mã | US / BR | Kịch bản và tiêu chí chấp nhận | Loại | Tầng | Dữ liệu kiểm thử | Kết quả mong đợi | Tự động hóa | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| TC-28 | US-10, BR-15, BR-29, BR-10 | Đặt COD: lưu bản sao giỏ và địa chỉ, trừ tồn kho, xóa giỏ; gửi lại cùng idempotency key trả đúng đơn cũ | + | I, E | 2 món giá 120.000đ, tồn kho 5, COD; gửi lại cùng mã lần đặt; sau đó đổi tên và giá sản phẩm | 201, tổng 270.000đ gồm phí ship 30.000đ; tồn kho còn 3, giỏ trống; gửi lại trả đơn cũ; đơn vẫn giữ tên và giá lúc mua | Có: `OrderIntegrationTest.placingCodOrderSnapshotsCartDeductsStockClearsCartAndIsIdempotent`; `e2e/order.spec.js` | Pass |
| TC-29 | BR-35 | Phí ship 30.000đ, miễn phí từ đúng 500.000đ | B | I | 2 món giá 250.000đ, tiền hàng đúng 500.000đ | Phí ship 0đ, tổng 500.000đ | Có: `OrderIntegrationTest.subtotalFromFiveHundredThousandShipsFree` | Pass |
| TC-30 | BR-09 | Thiếu tồn kho hoặc giá đổi so với lúc xem trước thì từ chối cả đơn (409) | − | I, F | Giỏ cần 3, tồn kho còn 2; giá đổi từ 100.000đ thành 110.000đ sau khi xem trước; giỏ trống; địa chỉ của người khác; phương thức `CARD` | 409 và không tạo đơn, không trừ kho; giá đổi thì 409 nêu tổng mới 240.000đ; giỏ trống 409, địa chỉ người khác 404, dữ liệu sai 400 | Có: `OrderIntegrationTest.notEnoughStockOrChangedPriceRejectsWholeOrder`, `.invalidOrdersAreRejected`; `pages/CheckoutPage.test.jsx` | Pass |
| TC-31 | BR-08 | 2 khách cùng mua chiếc cuối cùng thì chỉ 1 đơn thành công | B | I | Tồn kho 1, 2 khách đặt cùng lúc trên 2 luồng | 1 đơn thành công, 1 đơn bị từ chối (409); tồn kho 0, tổng số đã bán là 1 | Có: `OrderIntegrationTest.twoCustomersBuyingTheLastItemAtOnceSellOnlyOne` | Pass |
| TC-32 | US-20, BR-13, BR-16 | Khách tự hủy đơn Chờ xử lý thì hoàn kho; đơn đã Đang giao không hủy được | + / − | I | Đơn 2 món, tồn kho sau khi đặt là 3; hủy 2 lần; đơn thứ hai đang ở trạng thái SHIPPING; tài khoản khác hủy | Hủy xong tồn kho về 5, hủy lại không cộng thêm; đơn đang giao trả 409; tài khoản khác nhận 404 | Có: `OrderIntegrationTest.customerCancelsPendingOrderAndStockReturnsButNotOnceShipped` | Pass |
| TC-33 | US-09 | Sổ địa chỉ luôn đúng 1 địa chỉ mặc định, tối đa 10; API cần token khách | + / − | I | 2 địa chỉ, đổi địa chỉ mặc định, xóa địa chỉ đã dùng cho đơn, số điện thoại `123`, thêm địa chỉ thứ 11 | Luôn đúng 1 địa chỉ mặc định; đơn vẫn giữ địa chỉ lúc đặt; số điện thoại sai 400; địa chỉ thứ 11 trả 409; không token 401, admin 403 | Có: `OrderIntegrationTest.addressBookKeepsExactlyOneDefault`, `.ordersAndAddressesNeedCustomerToken` | Pass |
| TC-34 | US-10, BR-30 | VNPay: chỉ callback có chữ ký đúng mới chuyển đơn sang Đã thanh toán, gọi lại nhiều lần vẫn đúng 1 lần | + / − | I | Đơn 430.000đ; callback khách hủy (mã 24), chữ ký giả, sai số tiền, mã đơn lạ, callback đúng gửi 2 lần | `vnp_Amount` là 43000000; mã trả về lần lượt 97, 04, 01, rồi 00 và 02; đơn chỉ chuyển PAID 1 lần | Có: `PaymentIntegrationTest.onlineOrderIsPaidThroughSignedVnPayCallbacksOnlyOnce` | Pass |
| TC-35 | BR-14, BR-34 | Hủy đơn đã thanh toán thì hoàn tiền 1 lần, lỗi thì thử lại tối đa 3 lần rồi chờ xử lý tay; đơn ONLINE chưa trả quá 30 phút tự hủy, tiền về muộn được hoàn | − / B | I | Đơn 130.000đ đã trả tiền rồi hủy, API hoàn tiền lỗi 3 lần; đơn chưa trả đã quá 31 phút, tiền về sau khi đơn tự hủy | Tạo đúng 1 khoản hoàn tiền; sau 3 lần lỗi chuyển FAILED và admin xác nhận tay được; đơn quá hạn tự hủy và trả kho; tiền về muộn được hoàn | Có: `PaymentIntegrationTest.cancellingPaidOrderRefundsOnceRetriesThenNeedsManualHandling`, `.unpaidOnlineOrderIsCancelledAfterThirtyMinutesAndLatePaymentIsRefunded` | Pass |
| TC-36 | BR-16 (#93) | Đọc lại đơn sau khi chờ khóa thấy bản mới nhất, không hoàn kho 2 lần | B | I | Giao dịch A đọc đơn PENDING, giao dịch B hủy đơn, A đọc lại bằng 2 cách | Đọc thường vẫn thấy PENDING, đọc có khóa thấy CANCELLED | Có: `PaymentIntegrationTest.lockedReadSeesOrderChangedByAnotherTransactionAfterSnapshot` | Pass |
| TC-37 | US-11 | Danh sách và chi tiết đơn của tôi | + | F | Đơn COD chờ xử lý, đơn VNPay chưa trả, đơn có mã giảm giá, đơn Đã giao, mã đơn sai | Hiện đúng nhãn của 5 trạng thái; nút hủy, thanh toán, đánh giá chỉ hiện ở đơn phù hợp; mã sai báo không tìm thấy | Có: `pages/OrderDetailPage.test.jsx`, `services/orderApi.test.js`, `services/orderLabels.test.js` | Pass |

### 6.5 Gợi ý sản phẩm (US-12, US-13, US-23)

| Mã | US / BR | Kịch bản và tiêu chí chấp nhận | Loại | Tầng | Dữ liệu kiểm thử | Kết quả mong đợi | Tự động hóa | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| TC-38 | US-12 | Sản phẩm liên quan theo cosine thuộc tính; giữ thứ tự và lý do của ml-service, thiếu thì lấp bán chạy (BR-22) | + | I, U | ml-service trả 3 gợi ý (1 hết hàng, 1 là sản phẩm đang xem); tập 8 sản phẩm mẫu để tính cosine | Đủ 4 sản phẩm: giữ gợi ý hợp lệ kèm lý do, còn lại lấp bằng bán chạy; cùng danh mục và thương hiệu giống hơn chỉ cùng danh mục | Có: `RecommendationIntegrationTest.relatedKeepsMlOrderAndReasonsThenFillsWithBestSellers`; `test_recommendation_model.py::test_related_products`, `::test_vectors_have_unit_length_and_similar_products_are_closer` | Pass |
| TC-39 | US-12, BR-22 | ml-service lỗi, chậm quá 500 ms hoặc tắt thì dùng quy tắc, trang vẫn có gợi ý | − | U, I | ml-service giả trả 404, trả lời chậm 2 giây, bị tắt, không kết nối được | Client trả rỗng, không ném lỗi; trang sản phẩm vẫn có gợi ý cùng danh mục với nguồn `RULE` | Có: `MlServiceClientTest.errorsAndSlowAnswersGiveNothing`, `.unreachableOrDisabledServiceGivesNothing`; `RecommendationIntegrationTest.withoutMlServiceRelatedUsesRules` | Pass |
| TC-40 | US-13, BR-19 | Trang chủ đọc danh sách đã tính theo thứ tự, bỏ sản phẩm hết hàng; chưa đủ hành vi thì theo khảo sát; không có gì thì bán chạy | + / B | I, F | Danh sách đã tính có 11 sản phẩm, 1 hết hàng, 1 ngừng bán; khách chỉ có danh sách từ khảo sát; khách mới | 8 sản phẩm đúng thứ tự, nguồn BEHAVIOR; khách khảo sát có nguồn SURVEY; khách mới có nguồn POPULAR | Có: `RecommendationIntegrationTest.homeReadsStoredListInRankOrderAndSkipsUnavailableProducts`, `.listWithoutEnoughBehaviourComesFromSurveyAndNoListMeansBestSellers`; `components/PersonalRecommendations.test.jsx` | Pass |
| TC-41 | US-13 (#65) | Hàng "Vì bạn vừa xem / vừa thêm giỏ" lấy hành động mới nhất; tương tác mới nặng hơn tương tác cũ (bán rã 1 ngày) | + / B | I, U | Lượt xem 1 phút trước và giỏ 2 giờ trước; giỏ 1 phút trước và lượt xem 3 giờ trước; lượt xem 25 giờ trước; mua 60 ngày trước và thêm giỏ 2 phút trước | Hàng gợi ý theo hành động mới nhất; hành động quá 24 giờ không tính; hệ số lúc vừa xảy ra là 4, sau 1 ngày là 2,5 | Có: `RecommendationIntegrationTest.homeAddsRowForLatestViewWithoutCartItemsAndKeepsItOutOfMainList`, `.latestCartItemWinsOverOlderViewAndOldActivityIsIgnored`; `test_recommendation_model.py::test_recent_interaction_outweighs_older_ones`, `::test_recency_factor_halves_each_half_life` | Pass |
| TC-42 | US-13 | Không gợi ý sản phẩm đã mua, đang trong giỏ hoặc hết hàng; đa dạng danh mục | − | U | Khách đã mua sản phẩm 1, giỏ có sản phẩm 2, sản phẩm 8 hết hàng | Kết quả không có 1, 2, 8 và không lặp; khi bật đa dạng tối đa, 3 gợi ý đầu thuộc 3 danh mục | Có: `test_recommendation_model.py::test_behaviour_excludes_bought_cart_and_out_of_stock`, `::test_diversity_spreads_categories` | Pass |
| TC-43 | BR-20 | Hành động mới ghi yêu cầu tính lại; ml-service tính xong ghi danh sách và xóa yêu cầu trong cùng giao dịch; lỗi thì rollback và hẹn lại | + / − | I | Yêu cầu tính lại xử lý thành công; hàm xử lý ném lỗi; yêu cầu mới đến trong lúc đang tính; 3 yêu cầu trong 1 giao dịch | Thành công thì xóa yêu cầu cùng lúc ghi kết quả; lỗi thì quay lại, số lần thử là 1 và chờ 10 giây; yêu cầu đến giữa chừng được tính thêm 1 lần; yêu cầu trùng được gộp | Có: `test_recompute_worker.py::test_handler_writes_commit_together_with_delete`, `::test_failed_handler_rolls_back_and_schedules_retry`, `::test_request_arriving_during_computation_is_computed_once_more`; `ProductViewIntegrationTest.requestsOfOneTransactionAreMergedKeepingTheShortestDelay`, `.rolledBackTransactionWritesNoRequest` | Pass |
| TC-44 | BR-20 | Chỉ 1 tiến trình lấy việc trên 1 CSDL; lượt đủ lô thì lấy tiếp ngay (100.000 khách khoảng 29 phút) | B | I | 2 tiến trình trên 1 CSDL; khóa của CSDL khác; 5 yêu cầu, mỗi lô 2, thời gian chờ 30 giây | Tiến trình thứ hai không lấy việc đến khi tiến trình đầu dừng; khóa CSDL khác không chặn; 5 yêu cầu xong trong 5 giây | Có: `test_recompute_worker.py::test_only_one_worker_holds_the_lock`, `::test_lock_is_per_database`, `::test_full_batch_is_followed_by_next_batch_without_waiting` | Pass |
| TC-45 | BR-08 | Deadlock hoặc chờ khóa quá hạn thì chạy lại cả giao dịch, tối đa 3 lần | B | I | Lần chạy đầu gặp deadlock; gặp chờ khóa quá hạn; deadlock liên tục; lỗi nghiệp vụ | Chạy lại và thành công ở lần 2; deadlock liên tục thì dừng sau 3 lần; lỗi nghiệp vụ chỉ chạy 1 lần | Có: `ProductViewIntegrationTest.transactionRetryRunsTheWholeTransactionAgainAfterADeadlock`, `.transactionRetryAlsoRetriesALockWaitTimeout`, `.transactionRetryGivesUpAfterThreeAttemptsAndNeverRetriesOtherErrors` | Pass |
| TC-46 | US-23, BR-37, BR-41 | Cây khảo sát công khai, rẽ nhánh; câu trả lời phải đi đúng cây | + / − | I, F | Đọc cây khảo sát không token; trả lời Q2 trước Q1, thiếu câu, đáp án `NOPE`, 4 đáp án ở câu tối đa 3, thừa câu | Cây có 24 câu, bắt đầu từ Q1; mỗi trường hợp sai trả 400 kèm thông báo nêu rõ câu sai | Có: `SurveyIntegrationTest.surveyTreeIsPublicAndBranches`, `.answersMustFollowTheTree`; `pages/SurveyPage.test.jsx` | Pass |
| TC-47 | US-23, BR-42 (#124) | Chọn đồ nữ không bao giờ ra sản phẩm nam, kể cả khi lấp bán chạy; dịp sử dụng thu hẹp nhưng không bỏ loại đồ đã chọn | − / B | I, U | Khách nữ chọn balo; có balo nam, balo nữ, balo unisex và giày nam; khách nữ chọn giày thể thao và túi cho dịp đi làm | Có balo nữ và unisex, không có balo nam và giày nam; giày thể thao vẫn được giữ dù không hợp dịp | Có: `SurveyIntegrationTest.womenNeverGetMenProductsEvenWhenFillingWithBestSellers`, `.occasionNarrowsEachChosenItemTypeButNeverDropsOne`; `test_recommendation_model.py::test_survey_only_suggests_the_chosen_gender`; `test_gender.py::*` | Pass |
| TC-48 | US-23 | Kiểu tiết kiệm nới ngân sách 30% và xếp theo giá; kiểu thương hiệu đưa thương hiệu đã chọn lên đầu; trong ngân sách đứng trước | + / B | I, U | Khách tiết kiệm, tầm giá 200.000đ–500.000đ, hàng 250.000đ, 300.000đ, 900.000đ; khách chọn thương hiệu cụ thể; thương hiệu ngoài danh mục quan tâm | Tầm giá nới tới 650.000đ, xếp 250.000đ, 300.000đ rồi 900.000đ; thương hiệu đã chọn đứng đầu; thương hiệu ngoài danh mục trả 400 | Có: `SurveyIntegrationTest.saverPathKeepsMenCategoriesStretchesBudgetAndSortsByPrice`, `.brandPathOffersBrandsOfChosenCategoriesAndPutsChosenBrandFirst`; `test_recommendation_model.py::test_survey_keeps_to_the_budget_then_fills_from_outside` | Pass |
| TC-49 | US-23, BR-38 | Nhánh tìm quà chỉ xem kết quả, không lưu; lưu khảo sát thì ghi sở thích và yêu cầu tính lại; bỏ qua thì không hỏi lại | + / − | I | Trả lời nhánh tìm quà rồi gửi lưu; lưu khảo sát kiểu tiết kiệm rồi làm lại kiểu xu hướng; bỏ qua 2 lần | Quà tặng chỉ xem được, lưu trả 400; làm lại thì sở thích cũ được thay hết; bỏ qua chỉ có 1 dòng SKIPPED; không token 401 | Có: `SurveyIntegrationTest.giftPathIsEvaluatedButNeverSaved`, `.savingStoresPreferencesRequestsRecomputeAndRedoReplacesThem`, `.skippingIsRememberedSoTheSurveyDoesNotShowAgain`, `.ownSurveyNeedsCustomerToken` | Pass |
| TC-50 | US-13 (CTR) | Ghi lượt hiện, lượt bấm theo vị trí và nguồn; khách vãng lai ghi không tài khoản; admin bị bỏ qua; dữ liệu sai bị từ chối | + / − | I, F | Lượt hiện 2 sản phẩm của khách; lượt bấm của khách vãng lai có 1 mã sai; token admin; vị trí `CART_PAGE`; 21 sản phẩm; 8 lượt hiện và 1 lượt bấm | Ghi đúng 2 dòng kèm vị trí, nguồn, thứ tự; khách vãng lai ghi 1 dòng không tài khoản; admin ghi 0 dòng; dữ liệu sai 400; tỷ lệ bấm 12,5% | Có: `RecommendationEventIntegrationTest.*` (6 ca); `components/RecommendationGrid.test.jsx` | Pass |
| TC-51 | (đã bỏ) | Thử nghiệm A/B gợi ý đã bỏ cùng chức năng ngày 16/11/2026; số TC-51 để trống, các ca khác giữ nguyên số | | | | | | Đã bỏ |

### 6.6 Phân nhóm khách hàng và ưu đãi (US-18, US-19, US-21, US-22, US-24, US-25)

| Mã | US / BR | Kịch bản và tiêu chí chấp nhận | Loại | Tầng | Dữ liệu kiểm thử | Kết quả mong đợi | Tự động hóa | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| TC-52 | US-19, BR-23 | R, F, M chỉ tính đơn Đã giao của khách; K-Means tìm và đặt tên đúng các nhóm rõ; kết quả lặp lại được | + | U, I | Khách có 2 đơn Đã giao (200.000đ, 300.000đ), 1 đơn hủy, 1 đơn đang giao; 60 khách tạo sẵn theo 4 nhóm | R = 5, F = 2, M = 500.000đ; tìm ra 4 nhóm, nhóm VIP, NEW, LOST khớp hoàn toàn; huấn luyện 2 lần ra cùng tâm | Có: `test_segmentation_db.py::test_load_rfm_counts_only_delivered_orders_of_customers`; `test_segmentation_model.py::test_train_finds_and_names_clear_groups`, `::test_train_is_repeatable`, `::test_elbow_point_and_choose_k` | Pass |
| TC-53 | BR-23, BR-24 | Ít hơn 20 khách thì không huấn luyện; khách mới gán vào tâm gần nhất, không huấn luyện lại; khách không còn đơn thì bỏ nhóm | − / B | U, I | Dưới 20 khách (`MIN_CUSTOMERS` − 1); 29 khách giống hệt nhau; khách mới có R = 3, F = 1; khách có đơn bị chuyển thành đã hủy | 2 trường hợp đầu không huấn luyện; khách mới vào nhóm NEW, số mô hình không tăng; khách hết đơn thì bị bỏ khỏi nhóm | Có: `test_segmentation_model.py::test_train_needs_enough_varied_customers`, `::test_assign_new_customer_to_nearest_center`; `test_segmentation_db.py::test_assign_uses_current_model_without_retraining`, `::test_assign_without_model_trains_first_and_without_orders_removes_row` | Pass |
| TC-54 | BR-23 (#59) | Huấn luyện lại mỗi tuần; mỗi đêm gán lại theo R mới (khách lâu không mua chuyển nhóm); lỗi phân nhóm không chặn gợi ý | + / − | I | Chạy việc mỗi đêm ở ngày 0, ngày 6, ngày 7; khách mới không mua thêm trong 290 ngày; giả lập lỗi phân nhóm | Ngày 6 không huấn luyện lại, chỉ cập nhật R tăng 6; ngày 7 huấn luyện lại; khách chuyển sang LOST; lỗi phân nhóm vẫn ghi yêu cầu gợi ý | Có: `test_segmentation_db.py::test_retrain_if_due_once_a_week`, `::test_nightly_reassigns_with_current_recency_without_retraining`, `::test_reassign_moves_lapsed_customer_to_lost`, `::test_nightly_job_survives_segmentation_error` | Pass |
| TC-55 | US-18, US-19 | Admin xem danh sách khách (lọc tên, email, nhóm), chi tiết, đơn; kết quả phân nhóm; khách bị cấm | + / − | I, F | 4 khách, 2 khách thuộc nhóm VIP; tìm "pham moi" (không dấu), lọc VIP và NONE; cỡ trang 51; token khách | Tìm ra đúng 1 khách; lọc VIP ra 2, NONE ra 2; chi tiết hiện 1.500.000đ đã giao và R, F, M; tham số sai 400; khách nhận 403 | Có: `CustomerAdminIntegrationTest.*` (9 ca); `pages/SegmentPages.test.jsx`, `pages/AdminListPages.test.jsx` | Pass |
| TC-56 | US-25, BR-44 | Hồ sơ nhóm: doanh thu, nhịp mua, danh mục, giới tính và tuổi; danh sách cần chăm sóc theo nhịp riêng của khách | + / B | I | Nhóm LOYAL có 3 khách, 5 đơn Đã giao; nhóm NEW có 1 khách | LOYAL: doanh thu 800.000đ (61,5%), đơn trung bình 160.000đ, nhịp mua 15 ngày; 1 khách cần chăm sóc (nhịp 20 ngày, đã 60 ngày chưa mua); NEW không có nhịp mua | Có: `SegmentProfileIntegrationTest.profileSummarizesRevenueRhythmAndCategories`, `.profileSplitsCustomersByGenderAndAge`, `.careListHasRepeatBuyersPastTheirOwnRhythm`, `.segmentWithoutRepeatBuyersHasNoRhythm` | Pass |
| TC-57 | US-21, BR-30–BR-33 | Mã hợp lệ được áp ở bước xem trước, mã sai có lý do; đặt đơn dùng mã 1 lần, hủy đơn trả lại lượt; hết lượt thì dừng; không giảm hàng xuống dưới 5.000đ | + / − / B | I, F | Tiền hàng 240.000đ với mã giảm 50.000đ, mã 20% trần 30.000đ, mã hết hạn, chưa tới ngày, đã tắt, thiếu giá trị tối thiểu; mã còn 1 lượt; mã giảm 1.000.000đ cho đơn 120.000đ | Tổng 220.000đ và 240.000đ; mã sai báo đúng lý do; đặt đơn cộng 1 lượt, hủy đơn trả lại; hết lượt trả 409; giảm tối đa 115.000đ | Có: `VoucherIntegrationTest.previewAppliesValidCodeAndExplainsWhyOthersFail`, `.placingOrderWithVoucherUsesItOnceAndCancellingGivesItBack`, `.voucherStopsAtTotalUsageLimit`, `.discountNeverTakesGoodsBelowFiveThousand`; `pages/CheckoutPage.test.jsx` | Pass |
| TC-58 | US-22 | Admin tạo, sửa, tắt mã; dữ liệu sai bị từ chối; chỉ admin | + / − | I, F | Mã 10% trần 20.000đ, 100 lượt; tạo trùng mã khác hoa thường; phần trăm 150, hết hạn trước khi bắt đầu, mã "GIẢM GIÁ" | 201, mã lưu chữ hoa, còn 100 lượt; trùng mã 409; dữ liệu sai 400; tắt mã chuyển DISABLED; khách 403, không token 401 | Có: `VoucherIntegrationTest.adminCreatesListsUpdatesAndTurnsOffVoucher`, `.invalidVouchersAreRejected`, `.onlyAdminManagesVouchers`; `pages/VoucherAdminPage.test.jsx` | Pass |
| TC-59 | US-24, BR-43 | Tặng mã cho khách cần chăm sóc, chỉ họ dùng được; đếm đơn dùng mã; cần người nhận và mã hợp lệ | + / − | I | Tặng mã giảm 50.000đ cho khách cần chăm sóc của nhóm LOYAL; tặng cả nhóm 3 khách, 1 đơn 300.000đ dùng mã và 1 đơn hủy; nhóm không có khách cần chăm sóc | Chỉ khách được tặng dùng được mã; kết quả: 1 khách mua, tỷ lệ 33,3%, doanh thu 300.000đ, không tính đơn hủy; không có người nhận thì 409 | Có: `SegmentProfileIntegrationTest.giftingCareCustomersCreatesCodeOnlyTheyCanUse`, `.campaignResultsCountOrdersPlacedWithTheCode`, `.campaignNeedsRecipientsValidCodeAndAdmin` | Pass |
| TC-60 | US-24, BR-43 (#109) | Tự tặng mã chỉ cho khách vào nhóm sau khi bật; tối đa 1 mã mỗi 30 ngày khi đổi nhóm; 1 chương trình mỗi nhóm | + / B | I, U | Bật tự tặng mã hạn 7 ngày; 1 khách vào nhóm sau đó; khách đổi nhóm ngay và sau 31 ngày; bật chương trình thứ hai cùng nhóm | Chỉ khách mới vào nhóm nhận mã, hạn riêng 7 ngày; đổi nhóm trong 30 ngày không nhận thêm; chương trình thứ hai trả 409; đã dừng thì không tặng | Có: `SegmentProfileIntegrationTest.autoOfferGoesOnlyToCustomersWhoEnterTheGroupAfterItStarts`, `.customerGetsAtMostOneAutoOfferIn30DaysWhenMovingBetweenGroups`, `.autoOfferNeedsDaysRunsOneAtATimeAndStops`; `CampaignJobsTest.eachRunGrantsAutoOffers` | Pass |

### 6.7 Quản trị (US-16, US-17, US-26) và tính năng phụ (US-14, US-15)

| Mã | US / BR | Kịch bản và tiêu chí chấp nhận | Loại | Tầng | Dữ liệu kiểm thử | Kết quả mong đợi | Tự động hóa | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| TC-61 | US-16, BR-05 | Tạo sản phẩm với biến thể và ảnh; không phân loại thì đúng 1 biến thể; số giá trị phải bằng số tầng; trùng tổ hợp hoặc SKU bị từ chối | + / − | I, U, F | Giày 2 tầng (Kem/36 giá 350.000đ, Kem/37 giá 360.000đ), 2 ảnh; sản phẩm không phân loại có 2 biến thể; thiếu giá trị tầng; "Nâu" và "nau"; SKU trùng `VI-001` | 201 với đủ 2 biến thể và ảnh; sai số biến thể hoặc số tầng trả 400; trùng tổ hợp hoặc SKU trả 409 | Có: `CatalogAdminIntegrationTest.createProductWithVariantsAndImages`, `.productWithoutVariationHasExactlyOneVariant`, `.variantValuesMustMatchVariationCount`, `.duplicateVariantOrSkuIsRejected`; `ProductVariantTest.*`; `pages/CatalogAdminPages.test.jsx` | Pass |
| TC-62 | US-16, BR-36 | Xóa mềm ẩn sản phẩm và trả SKU về NULL; danh mục còn sản phẩm không xóa được; trùng tên không phân biệt hoa thường | − | I | Xóa sản phẩm có SKU `DEP-40-DEN` rồi tạo sản phẩm mới cùng SKU; xóa danh mục còn sản phẩm; tạo "GIÀY NAM" khi đã có "Giày nam" | Sản phẩm bị ẩn, SKU dùng lại được; danh mục còn sản phẩm trả 409; trùng tên trả 409 | Có: `CatalogAdminIntegrationTest.softDeleteHidesProductAndReleasesSku`, `.categoryWithProductsCannotBeDeleted`, `.categoryCrudAndDuplicateNameIgnoringCase` | Pass |
| TC-63 | US-16 | API admin từ chối khách và người chưa đăng nhập | − | I | Token khách gọi xem sản phẩm và tạo danh mục; gọi không token | 403 với khách, 401 khi không token | Có: `CatalogAdminIntegrationTest.adminApisRejectCustomerAndAnonymous` | Pass |
| TC-64 | US-17, BR-12, BR-13 | Admin chỉ chuyển đơn tới trạng thái kế tiếp; hủy được đến trước Đã giao | + / − | I, E | Đơn PENDING chuyển thẳng SHIPPING; đi từng bước tới DELIVERED; lùi trạng thái; hủy khi đang giao và sau khi đã giao | Nhảy cóc hoặc lùi trả 409; từng bước trả 200; hủy khi đang giao hoàn kho về 5; hủy đơn đã giao trả 409; đã giao thì ghi 2 yêu cầu tính lại | Có: `OrderIntegrationTest.adminMovesOrderForwardOneStepAndCanCancelUntilDelivered`; `e2e/admin-order.spec.js`; `pages/OrderAdminDetailPage.test.jsx` | Pass |
| TC-65 | US-26, BR-45 | Bảng điều khiển: doanh thu đơn Đã giao theo ngày giờ Việt Nam, bán chạy, hiệu quả gợi ý; khoảng trống ra số 0; khoảng ngày sai trả 400 | + / − / B | I, F | 2 đơn Đã giao 230.000đ (01:00 giờ Việt Nam) và 100.000đ, 1 đơn chờ, 1 đơn hủy, 1 đơn ngoài khoảng; khoảng không có đơn; khoảng 367 ngày | Doanh thu 330.000đ vào đúng ngày 3/3, 4 đơn, trung bình 165.000đ; khoảng trống ra 0; quá 366 ngày hoặc ngày ngược trả 400 | Có: `DashboardIntegrationTest.*` (3 ca); `pages/DashboardPage.test.jsx` | Pass |
| TC-66 | US-14 | Thêm 2 lần vẫn 1 dòng, mới nhất trước; bỏ không có cũng không lỗi; tối đa 100; chỉ khách | + / − / B | I, F | Thêm cùng sản phẩm 2 lần; bỏ sản phẩm 2 lần; thêm sản phẩm thứ 101; token admin | Vẫn 1 dòng cho sản phẩm đó; bỏ lần 2 không lỗi; sản phẩm thứ 101 trả 409; admin 403, không token 401 | Có: `WishlistIntegrationTest.*` (4 ca); `pages/WishlistPage.test.jsx`, `components/WishlistButton.test.jsx` | Pass |
| TC-67 | US-15, BR-17, BR-18 | Chỉ sản phẩm thuộc đơn Đã giao mới đánh giá được, sửa được; dữ liệu sai và sản phẩm đã xóa bị từ chối; danh sách chờ đánh giá mỗi sản phẩm 1 lần | + / − | I, F | 2 khách đã nhận hàng, chấm 4 rồi sửa thành 5 và chấm 2; khách có đơn đang giao; 0 và 6 sao; nhận xét 1.001 ký tự; 1 sản phẩm mua 2 đơn | Điểm trung bình 3,5 từ 2 đánh giá; chưa nhận hàng trả 409; dữ liệu sai 400; danh sách chờ hiện sản phẩm đó 1 lần | Có: `ReviewIntegrationTest.*` (6 ca); `components/ProductReviews.test.jsx`, `components/PendingReviews.test.jsx` | Pass |

### 6.8 Dữ liệu mẫu và dịch vụ nền

| Mã | Yêu cầu | Kịch bản và tiêu chí chấp nhận | Loại | Tầng | Dữ liệu kiểm thử | Kết quả mong đợi | Tự động hóa | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| TC-68 | Danh mục mẫu (BR-05, BR-36) | Cả 2 file mẫu (4.212 sản phẩm H&M, 1.050 sản phẩm Tiki) qua đủ quy tắc như admin tự thêm; chữ ở dạng NFC; chỉ nạp khi bảng trống | + / − | U | 2 file mẫu `hm-catalog.json`, `tiki-catalog.json`; sản phẩm thiếu giá trị cỡ; bảng sản phẩm đã có dữ liệu | Nạp đủ số sản phẩm trong file, không có chữ tách dấu; sản phẩm lỗi thì dừng và nêu tên; bảng đã có dữ liệu thì không nạp | Có: `CatalogSeedServiceTest.*` (7 ca); `test_build_tiki_catalog.py` (16 ca, gồm tầng Màu sắc) | Pass |
| TC-69 | Dữ liệu mô phỏng | Chỉ đụng tài khoản `@mophong.test`; kiểu khách tái tạo được; bản đồ dịp sử dụng cố định (#126) | + | U | Danh mục mẫu, `seed` cố định, chạy 2 lần; số khách âm; CSDL rỗng | Cùng `seed` ra cùng dữ liệu; chạy lại thay dữ liệu cũ; đơn, đánh giá, khảo sát đúng quy tắc của cửa hàng; đầu vào sai báo lỗi | Có: `test_simulation.py` (22 ca) | Pass |
| TC-70 | Sức khỏe dịch vụ | `GET /health` của ml-service trả UP mà không chạm CSDL; cấu hình đọc từ biến môi trường | + | U | MySQL không kết nối được (cổng 1); biến môi trường đặt và không đặt | `/health` vẫn trả `{"status": "UP"}`, hàng đợi báo `OperationalError`; cấu hình đọc đúng biến, thiếu thì dùng mặc định | Có: `test_health.py`, `test_config.py` | Pass |

## 7. Ca kiểm thử thủ công

Các ca này cần dịch vụ bên ngoài, tài khoản thật hoặc mắt người. Chúng được chạy tay và ghi kết quả.

| Mã | Nội dung | Ngày, nơi chạy | Kết quả |
|---|---|---|---|
| MT-01 | Thanh toán VNPay sandbox bằng thẻ test trên staging: VNPay gọi IPN về, đơn chuyển "Đã thanh toán" | 22/10/2026, staging | Pass (log `Nhận IPN VNPay`, PR #23) |
| MT-02 | Quên mật khẩu: nhận email thật qua Gmail SMTP, mở liên kết, đặt lại mật khẩu | 01/11/2026, máy sinh viên và staging | Pass |
| MT-03 | Khảo sát: chạy hết 7.377 đường trả lời qua `POST /api/survey/evaluate`, cả khi có và không có ml-service | 04/11/2026, môi trường thử | Pass. Kết quả: 0 sản phẩm sai giới tính, 0 lỗi, luôn đủ 8 sản phẩm, không ra ngoài loại đồ đã chọn |
| MT-04 | Sao lưu CSDL staging: dump rồi khôi phục vào CSDL mới, so số bảng và số dòng | 04/11/2026 | Pass (PR #114) |
| MT-05 | Giám sát: UptimeRobot báo email khi `/actuator/health` không trả `"status":"UP"` | 29/10/2026, staging | Pass (PR #61) |
| MT-06 | Dữ liệu mẫu có tầng Màu sắc sau khi nạp lại: 1.050 sản phẩm, 69 sản phẩm có Màu sắc; tài khoản demo đăng nhập được | 05/11/2026, máy sinh viên và staging | Pass |
| MT-07 | Đánh giá ngay ở chi tiết đơn Đã giao, mục "Chờ đánh giá", dải nhắc ở trang chủ | 05/11/2026, máy thử (backend, MySQL, bản build frontend) | Pass (PR #134) |
| MT-08 | Ảnh minh họa: 42/42 danh mục có ảnh, không có ảnh trùng giữa các danh mục, sản phẩm đứng cạnh nhau khác ảnh | 05/11/2026, xem tờ ảnh thu nhỏ | Pass (PR #131, #135) |

## 8. Kết quả kiểm thử

### 8.1 Test tự động trên `main` (commit `5db77d6`, 27/12/2026)

| Bộ test | Số test | Kết quả | Độ phủ dòng |
|---|---:|---|---|
| Backend (JUnit, JaCoCo) | 241 lần chạy | 241 pass, 0 lỗi | 93,4% (nhánh 84,4%) |
| ml-service (pytest, pytest-cov) | 244 | 244 pass | 98,0% (nhánh 92,7%) |
| Frontend (Vitest) | 435 (59 file) | 435 pass | 87,2% (nhánh 83,0%) |
| E2E (Playwright, Chromium) | 11 | 11 pass | — |

- **CI:** các job Backend, Frontend, ML service, Docker images, SonarQube Cloud, gitleaks và Deploy staging đều xanh.
- **Từ 22/10 đến 27/12/2026:** 105 lần deploy staging thành công. Từ 16/12 đến 21/12 máy ảo staging tắt nên job Deploy staging báo lỗi kết nối; các job kiểm tra vẫn xanh.
- Báo cáo độ phủ, linter và quét secret của commit này ở `quality_reports/`.

### 8.2 Chỉ tiêu phi chức năng

Đo ngày 27/12/2026 trên danh mục H&M 4.212 sản phẩm: 50 khách đồng thời, 180 giây, 13.304 yêu cầu, 0 lỗi. Lần đo này phát hiện trang danh sách chậm (P95 2.007 ms) sau khi đổi danh mục ngày 04/12; đã sửa rồi đo lại, bảng dưới là số sau khi sửa. Môi trường và lần đo 04/11 ở `perf/README.md`.

| Chỉ tiêu (Bảng 3.9) | Ngưỡng | Kết quả | Đạt |
|---|---|---|---|
| P95 đọc dữ liệu (danh sách, tìm kiếm, chi tiết, gợi ý trang chủ) | < 1.000 ms | 153 ms | Đạt |
| P95 gợi ý tính khi yêu cầu (liên quan, mua cùng) | < 1.500 ms | 104 ms | Đạt |
| P95 ghi có giao dịch (đăng ký, địa chỉ, lượt xem, giỏ) | < 2.000 ms | 45 ms | Đạt |
| P95 xác nhận đơn hàng | < 2.000 ms | 66 ms | Đạt |
| Gợi ý đổi sau hành động rõ ý | ≤ 10 s | khoảng 5,6 s (P95) | Đạt |
| Gợi ý đổi sau lượt xem | ≤ 1 phút | khoảng 33 s (P95) | Đạt |
| Staging qua internet: P95 đọc dữ liệu (5.936 yêu cầu chỉ đọc, 50 khách, 120 giây, 0 lỗi) | < 1.000 ms | 530 ms (trước khi sửa 3.573 ms) | Đạt |
| Staging qua internet: P95 gợi ý tính khi yêu cầu | < 1.500 ms | 262 ms (trước khi sửa 2.339 ms) | Đạt |
| Tính lại gợi ý cho 100.000 khách mỗi đêm | < 30 phút | khoảng 21 phút (đo 12,4 ms mỗi khách) | Đạt |
| Lighthouse Accessibility (KPI K8), 6 trang | ≥ 90 | 100 cả 6 trang | Đạt |

### 8.3 Chất lượng mô hình học máy

Đây là đánh giá ngoại tuyến trên **dữ liệu mô phỏng**, chưa phải dữ liệu người dùng thật (Mục 9).

**Gợi ý** (seed 2026, 209 khách có hành vi; đo ở 10 gợi ý đầu):

| Cách gợi ý | Tỷ lệ trúng | NDCG |
|---|---:|---:|
| Kết hợp (hybrid) | 0,287 | 0,106 |
| Chỉ bán chạy | 0,124 | 0,052 |
| Khách mới, khảo sát + bán chạy (172 khách) | 0,378 | — |
| Khách mới, chỉ bán chạy | 0,233 | — |

- Kết quả trên 3 seed: hybrid trúng 0,209–0,287, gấp 2,1–2,3 lần chỉ bán chạy.
- Số liệu đầy đủ ở Bảng 5.1 và 5.4 của báo cáo.

**Phân nhóm:** Silhouette 0,44, K = 3, ARI 0,39 trên dữ liệu mô phỏng với danh mục H&M hiện tại (chạy lại 27/12/2026, khớp Bảng 8.1 của báo cáo). Bản cam kết ghi 0,384 (K = 4, ARI 0,50) vì đo khi website còn dùng danh mục Tiki. Cả hai trên KPI 0,3; trên dữ liệu H&M thật là 0,375.

Các số về **gợi ý** ở bảng trên cũng đo trên danh mục Tiki; kết quả chính của đề tài lấy trên dữ liệu H&M thật (K1, `data/hm/ket-qua-toan-bo.md`).

### 8.4 Lỗi

Đến 17/12/2026 có 64 issue lỗi, đã đóng 64, không còn lỗi đang mở. Lỗi Critical duy nhất (#94) đã sửa và có test hồi quy (TC-16).

## 9. Hạn chế và việc còn lại

- **Chưa thực nghiệm với người dùng thật:** chưa đo SUS.
  - Chức năng thử nghiệm A/B đã bỏ ngày 16/11/2026: website chưa có khách thật, muốn có kết luận cần khoảng 900 khách mỗi nhóm, nên thử nghiệm A/B để ở hướng phát triển.
- **Số liệu học máy ở Mục 8.3 là dữ liệu mô phỏng:** chỉ cho biết mô hình chạy đúng hướng.
- **E2E chỉ chạy Chromium bản desktop với 11 ca.** Các luồng VNPay (cần cổng thanh toán ngoài), tặng mã theo nhóm khách và quản trị sản phẩm chỉ có test integration và Vitest, chưa có E2E.
- **Postman collection chưa chạy tự động** (chưa dùng newman). Tầng API được phủ bằng MockMvc trong các lớp `*IntegrationTest`.
- **Đo tải chạy trên máy thử đã giới hạn 2 vCPU** cho giống staging. Đo tải đủ thao tác gọi thẳng backend vì có đặt đơn thật; staging đo riêng qua internet ở chế độ chỉ đọc bằng workflow "Đo staging" (`.github/workflows/do-staging.yml`), kết quả ở `perf/README.md`.
- **Pull Request do sinh viên tự xem lại** (đề tài 1 người), không có người thứ hai duyệt. Bù lại, cổng SonarQube và 5 job CI khác là điều kiện bắt buộc, không đạt thì không merge được.
