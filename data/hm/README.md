# Dữ liệu mua hàng thật: H&M (Kaggle)

Dùng để kiểm chứng mô hình gợi ý và phân nhóm khách hàng của ml-service trên hành vi mua thật.
Dữ liệu mô phỏng (`ml-service/app/simulation`)
vẫn giữ để demo và để đo ARI (chỉ mô phỏng mới biết trước kiểu thật của từng khách). Lịch sử mua
H&M **không** nạp vào cửa hàng: cửa hàng luôn học từ đơn hàng của chính nó, tính lại mỗi đêm. Từ
04/12/2026 **danh mục sản phẩm** của cửa hàng thì lấy từ H&M (mục "Danh mục sản phẩm của website"
bên dưới), để hàng trên website và số đo ngoại tuyến cùng một nguồn.

- Nguồn: cuộc thi "H&M Personalized Fashion Recommendations" của H&M Group trên Kaggle (2022),
  <https://www.kaggle.com/competitions/h-and-m-personalized-fashion-recommendations>.
- Điều kiện dùng (luật cuộc thi, mục 7): 7A chỉ cho dùng phi thương mại, cho nghiên cứu học thuật
  và giáo dục; 7B không được truyền, sao chép, công bố hay chia sẻ lại dữ liệu cho người chưa đồng
  ý luật. Vì vậy repo **không** chứa tệp gốc, dữ liệu khách hay giao dịch (`data/hm/raw/`,
  `data/hm/mau/` nằm trong `.gitignore`); ngoại lệ duy nhất là danh mục sản phẩm của website (cuối
  tệp này). Kết quả đánh giá chỉ có số tổng hợp: `ket-qua.md` (mẫu 5% khách),
  `ket-qua-toan-bo.md` (toàn bộ khách), `ket-qua-giay-tui-phu-kien.md` (toàn bộ khách, chỉ giày,
  túi, phụ kiện), `ket-qua-luong-du-lieu.md` (cần bao nhiêu dữ liệu để mô hình xếp hạng hơn công
  thức, mẫu 5% khách) và `ket-qua-mua-lai.md`, `ket-qua-mua-lai-mau-5.md` (tính cả món khách
  mua lại, toàn bộ khách và mẫu 5%).
- Nội dung: lịch sử mua thật của khách H&M (cửa hàng và trực tuyến) từ 20/09/2018 đến 22/09/2020;
  `articles.csv` có loại hàng, màu, mô tả của từng sản phẩm; `customers.csv` có tuổi khách. Mã khách
  đã được băm, giá đã được quy đổi về thang riêng (không phải tiền thật).
- Cỡ bộ đầy đủ: 31.788.324 dòng giao dịch, 1.371.980 khách, 105.542 sản phẩm-màu. Mẫu 5% khách dùng
  để đánh giá: 68.570 khách trong `customers.csv`, 1.574.807 dòng giao dịch (5,0%). Toàn bộ khách:
  1.362.281 khách có giao dịch, 9.174.457 đơn, 46.834 sản phẩm (gộp các màu của cùng mẫu).

## Chạy lại

1. Tạo tài khoản Kaggle, mở trang cuộc thi, đồng ý luật và chờ Kaggle xác minh tài khoản.
2. Ở tab Data, tải riêng 3 tệp `transactions_train.csv` (khoảng 3,5 GB), `articles.csv`,
   `customers.csv`. Không cần thư mục `images` (khoảng 30 GB), đừng bấm "Download All". Chép vào
   `data/hm/raw/` (để nguyên tệp `.zip` cũng được).
3. Trong `ml-service/`:

   ```powershell
   uv run python -m scripts.eval_hm
   ```

   Script ghi `data/hm/ket-qua.md`. Với mẫu 5% khách, lần chạy ngày 17/11/2026 mất 11 phút (máy 4
   nhân, 16 GB RAM), RAM cao nhất khoảng 1,6 GB. Cách ánh xạ sang cửa hàng, cách lấy mẫu 5% khách,
   cách cắt theo thời gian, cách học và chọn cấu hình mô hình xếp hạng và các phép kiểm tra phân
   nhóm ghi ở đầu `ml-service/scripts/eval_hm.py`.

4. Chạy trên toàn bộ khách:

   ```powershell
   uv run python -m scripts.eval_hm --sample 1000 --stability-rounds 5
   ```

   Lần chạy ngày 17/11/2026 (máy 4 nhân, 16 GB RAM) đọc tệp mất khoảng 4 phút, phần đánh giá
   69 phút, RAM cao nhất khoảng 8,4 GB, nên trên máy 16 GB cần tắt bớt ứng dụng khác (Docker
   Desktop, trình duyệt). Script ghi đè `ket-qua.md`: đổi tên tệp vừa ghi thành
   `ket-qua-toan-bo.md`, rồi lấy lại kết quả mẫu 5% bằng `git checkout -- data/hm/ket-qua.md`.

5. Chỉ giày, túi, phụ kiện (cùng loại hàng với website):

   ```powershell
   uv run python -m scripts.eval_hm --sample 1000 --products shoes-bags-accessories --stability-rounds 5
   ```

   Script chỉ giữ nhóm hàng `Shoes`, `Bags`, `Accessories` (cột `product_group_name` của
   `articles.csv`), coi như H&M chỉ bán những loại hàng đó: đơn, khách, R/F/M và gợi ý chỉ tính
   trên phần này, mô hình xếp hạng học trên chính phần này (cấu hình giữ nguyên). Kết quả ghi vào
   `ket-qua-giay-tui-phu-kien.md`, không đè `ket-qua.md`; phần đầu tệp có tỷ lệ lượt mua được giữ
   và 10 loại hàng mua nhiều nhất. Lần chạy ngày 17/11/2026 (máy 4 nhân, 16 GB RAM, chạy cùng lúc
   việc khác) mất khoảng 23 phút: đọc tệp 2,5 phút, phần đánh giá 20 phút; RAM cao nhất khoảng
   3,7 GB.

6. Cần bao nhiêu dữ liệu để mô hình xếp hạng hơn công thức (căn cứ của ngưỡng `MIN_POSITIVES`
   trong `ml-service/app/recommendation/ranker.py`):

   ```powershell
   uv run python -m scripts.eval_hm --data-size
   ```

   Chia mẫu 5% khách thành các phần rời nhau theo mã khách băm (mỗi phần 0,2%, 0,5%, 1% hoặc 2,5%
   khách H&M), mỗi phần như 1 cửa hàng riêng: tự học mô hình xếp hạng rồi so với công thức hybrid
   trên 3 tuần kiểm định (không dùng tuần kiểm tra). Kết quả ghi vào `ket-qua-luong-du-lieu.md`.
   Lần chạy ngày 17/11/2026 mất khoảng 34 phút (máy 4 nhân, 16 GB RAM, numpy và scikit-learn chạy 1
   luồng), RAM cao nhất khoảng 1,1 GB. Kết quả: phần có trung bình 370 và 1.059 lượt mua trúng ứng
   viên thì mô hình xếp hạng kém công thức (−1,6 và −1,2 điểm %), 2.285 lượt thì ngang (+0,1, khoảng
   tin cậy chứa 0), 6.067 lượt thì hơn rõ (+2,0, từ +1,3 đến +2,6), nên ngưỡng đặt ở 5.000.

7. Tính cả món khách mua lại (16/12/2026, số chính của báo cáo ở mục 5.6; website vẫn không gợi ý lại món đã
   mua):

   ```powershell
   uv run python -m scripts.eval_hm --sample 1000 --repurchase
   ```

   Cách chấm của cuộc thi H&M: trúng khi khách mua bất kỳ món nào trong 10 món gợi ý, kể cả món đã
   mua trước đó. Ghi `ket-qua-mua-lai.md` (bản mẫu 5% đổi tên thành `ket-qua-mua-lai-mau-5.md`).
   Toàn bộ khách, tuần kiểm tra: mô hình xếp hạng cộng các món khách mua trong 28 ngày gần nhất
   trúng 20,9%, bán chạy 7 ngày kể cả món đã mua 11,9%. Tập khách đánh giá khác với cách chỉ tính món mới nên
   không so trực tiếp với 15,7%.

## Giới hạn

- Giá đã được quy đổi nên M (tổng chi) chỉ so sánh tương đối giữa các khách.
- Không có mã hóa đơn: 1 khách, 1 ngày, 1 kênh bán được coi là 1 đơn.
- Không có lượt xem, giỏ hàng, khảo sát: phần gợi ý cho khách mới (khởi động lạnh bằng khảo sát)
  vẫn chỉ đánh giá được trên dữ liệu mô phỏng. Cả bộ là 1 hãng nên không có khối thương hiệu.
- Sản phẩm của H&M chủ yếu là quần áo. Trước 04/12/2026 cửa hàng chỉ bán giày, túi, phụ kiện nên
  phần này của H&M (7,4% lượt mua) được đánh giá riêng ở `ket-qua-giay-tui-phu-kien.md`; từ
  04/12/2026 cửa hàng bán cả quần áo, nên kết quả trên toàn bộ sản phẩm (`ket-qua-toan-bo.md`)
  gần với cửa hàng hơn. Nhóm
  Accessories của H&M có cả trang sức (khuyên tai, vòng cổ), website không bán; vớ H&M xếp vào
  nhóm khác nên không có trong phần này. Kết quả cho thấy thuật toán chạy được trên hành vi mua
  thật; áp dụng cho cửa hàng thật thì hệ thống tự học lại trên dữ liệu của cửa hàng đó.
- Mô hình không dùng ảnh sản phẩm. Từ 10/12/2026 sản phẩm mẫu đã có ảnh thật (1 ảnh mỗi sản
  phẩm), nên thêm vector ảnh vào phần gợi ý theo nội dung là hướng mở rộng làm được, chưa làm.

## Danh mục sản phẩm của website (từ 04/12/2026)

`ml-service/scripts/build_hm_catalog.py` chọn 4.212 sản phẩm (42.472 biến thể) trong 55 danh mục và ghi
`backend/src/main/resources/seed/hm-catalog.json`; backend nạp tệp này lúc khởi động khi bảng
`product` chưa có dòng nào (như bộ Tiki trước đây).

- Mục đích: chỉ để học tập và chấm tiểu luận, không thương mại (luật cuộc thi điều 7A). Điều 7B cấm
  chia sẻ lại dữ liệu cho người chưa đồng ý luật; Mạnh chọn (04/12/2026) vẫn đưa tập con nhỏ này lên
  repo và máy chủ dùng thử, rồi cùng ngày chọn thêm quần áo, tối đa 100 sản phẩm mỗi danh mục (bản
  đầu chỉ giày, túi, phụ kiện, 777 sản phẩm); tách riêng 1 tệp để gỡ dễ, và chỉ lấy tên,
  mô tả, màu, loại hàng, giá tương đối của sản phẩm; không có dữ liệu khách hay giao dịch nào.
- Chọn: hàng người lớn (Ladieswear, Divided = nữ; Menswear = nam) nhóm giày, túi, phụ kiện, vớ và
  quần áo (20 danh mục mới: Áo thun, Áo sơ mi, Áo len, áo nỉ, Áo khoác, Quần dài, Quần short, Váy
  đầm, Chân váy, Đồ lót, Đồ bơi, Đồ ngủ; khảo sát nối ở migration V16);
  loại hàng H&M đổi sang tên danh mục cũ của website (ảnh minh họa, khảo sát, mô phỏng vẫn dùng
  được); mỗi danh mục tối đa 100 sản phẩm mua nhiều nhất trên toàn bộ dữ liệu. Trang sức,
  cà vạt, đồng hồ không có danh mục tương ứng nên bỏ; 7 danh mục cũ không có hàng H&M (Balo laptop,
  Balo du lịch, Cặp chống sốc laptop, Vali, Khẩu trang, Ghim cài áo, Phụ kiện vệ sinh giày).
- Giữ nguyên từ dữ liệu: tên `prod_name` (tên viết hoa toàn bộ đổi về hoa chữ đầu), mô tả
  `detail_desc` (tiếng Anh, cắt ở 300 ký tự), màu `colour_group_name` (dịch sang tiếng Việt), mỗi
  màu là 1 biến thể. Sinh thêm: giá = trung vị giá bán × 10.000.000 làm tròn nghìn đồng (giá H&M đã
  bị quy đổi về thang riêng, nên chỉ là giá tương đối), cỡ giày (nữ 35–39, nam 39–43), cỡ quần áo
  S–XL, tồn kho,
  mã SKU `HM<article_id>-<cỡ>`.
- Ảnh thật (từ 10/12/2026, Mạnh chọn): mỗi sản phẩm 1 ảnh của màu bán nhiều nhất, lấy từ thư
  mục `images/` của cuộc thi (cùng luật 7A/7B), thu vào khung vuông 480 px WebP ở
  `frontend/public/anh-hm/<article_id>.webp`, đường dẫn ghi vào `imageUrls` của
  `hm-catalog.json`. 21 sản phẩm không màu nào có ảnh thì hiện ảnh minh họa CC0 theo danh mục, hoặc hình vẽ SVG với
  danh mục quần áo (chưa có ảnh minh họa).
  Dựng lại (ở gốc repo, cần khóa API Kaggle, xem đầu script):

  ```powershell
  uv run data/hm/anh_hm.py download   # tải từng ảnh cần dùng vào data/hm/raw/images/
  uv run data/hm/anh_hm.py build      # thu nhỏ, ghi imageUrls
  ```

  `build_hm_catalog` tự ghi lại `imageUrls` theo ảnh có trong `anh-hm`. CSDL đã nạp bộ H&M không
  cần xóa: lúc khởi động backend gắn ảnh cho sản phẩm mẫu chưa có ảnh, nhận ra qua mã SKU
  (`CatalogSeedService.attachMissingImages`).
- Từ khóa khảo sát tiếng Anh cho khớp tên, mô tả H&M: migration V15.
- Dựng lại (cần 2 tệp `articles.csv`, `transactions_train.csv` trong `data/hm/raw/`, khoảng 3 phút):

  ```powershell
  uv run python -m scripts.build_hm_catalog
  ```

- Đổi danh mục trên CSDL đã nạp bộ Tiki: việc nạp chỉ chạy khi chưa có sản phẩm, nên phải xóa dữ
  liệu MySQL (`docker compose down -v` trên máy, xóa volume MySQL trên staging, mất cả tài khoản và
  đơn), khởi động lại để nạp, rồi chạy lại dữ liệu mô phỏng. Quay về Tiki: đặt
  `CATALOG_SEED_LOCATION=classpath:seed/tiki-catalog.json` rồi làm như trên.
