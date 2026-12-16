# Đánh giá trên dữ liệu H&M, tính cả sản phẩm mua lại

Số phụ, khác cách đo chính (ket-qua.md, chỉ sản phẩm mới): ở đây trúng = ít nhất 1 trong 10 sản phẩm gợi ý được mua trong 7 ngày sau mốc, KỂ CẢ món khách đã mua trước đó (như cách chấm của cuộc thi H&M). Khách đánh giá: khách có lịch sử mua và mua bất kỳ món nào trong tuần. Mô hình xếp hạng học y như website (chỉ món mới); "Mô hình + mua lại" đặt vài món khách mua gần nhất lên đầu rồi lấp bằng gợi ý của mô hình. Website hiện không gợi ý lại món đã mua.

## Dữ liệu

Mẫu 5,0% khách (8 ký tự đầu của mã khách đổi sang số, chia 1000 dư nhỏ hơn 50). Từ 20/09/2018 đến 22/09/2020: 68.114 khách, 453.384 đơn (khách, ngày, kênh), 1.574.807 lượt mua, 36.191 sản phẩm; 67,1% khách có từ 2 đơn, trung bình 6,7 đơn mỗi khách; 98,8% khách có tuổi.

Loại hàng nhiều lượt mua nhất (product_type_name, 10 loại đầu):

| Loại hàng | Lượt mua | Tỷ lệ |
|---|---:|---:|
| Trousers | 208.210 | 13,2% |
| Dress | 158.995 | 10,1% |
| Sweater | 138.278 | 8,8% |
| T-shirt | 111.065 | 7,1% |
| Top | 78.228 | 5,0% |
| Blouse | 74.194 | 4,7% |
| Vest top | 69.974 | 4,4% |
| Bra | 66.701 | 4,2% |
| Shorts | 56.879 | 3,6% |
| Bikini top | 56.012 | 3,6% |

## Gợi ý sản phẩm, tính cả mua lại

### Tuần kiểm định 09/09–15/09/2020

Đánh giá 3.219 khách. Tuần này chỉ dùng để chọn số chỗ dành cho món mua lại, không phải kết quả.

Mô hình xếp hạng học trên 5 tuần từ 05/08 đến 08/09/2020: 16.560 lượt khách, 1.234.177 dòng ứng viên, 12.226 lượt mua trúng ứng viên (28 đặc trưng).

8,9% sản phẩm khách mua trong tuần là món đã mua trước mốc; 5,3% khách chỉ mua lại món cũ.

Thử các cấu hình trộn (5 cấu hình tốt nhất):

| Cấu hình | Tỷ lệ trúng |
|---|---:|
| Mô hình + mua lại (6/10 chỗ, món mua trong 28 ngày) | 18,9% |
| Mô hình + mua lại (8/10 chỗ, món mua trong 28 ngày) | 18,8% |
| Mô hình + mua lại (10/10 chỗ, món mua trong 28 ngày) | 18,8% |
| Mô hình + mua lại (4/10 chỗ, món mua trong 28 ngày) | 18,5% |
| Mô hình + mua lại (4/10 chỗ, mọi món đã mua) | 18,3% |

| Cách gợi ý | Tỷ lệ trúng | Khoảng tin cậy 95% | NDCG@10 | Độ phủ |
|---|---:|---|---:|---:|
| Mô hình + mua lại (6/10 chỗ, món mua trong 28 ngày) | 18,9% | 17,6% – 20,2% | 0,069 | 7,0% |
| Mô hình xếp hạng, chỉ món mới (như website) | 12,6% | 11,5% – 13,8% | 0,034 | 1,6% |
| Mua lại món mua gần nhất (không mô hình) | 15,2% | 14,0% – 16,4% | 0,062 | 23,0% |
| Bán chạy 7 ngày trước mốc, kể cả món đã mua | 11,2% | 10,1% – 12,3% | 0,031 | 0,0% |

| So sánh | Chênh lệch tỷ lệ trúng (điểm %) | Khoảng tin cậy 95% | Kết luận |
|---|---:|---|---|
| Mô hình + mua lại − Mô hình xếp hạng, chỉ món mới (như website) | +6,2 | +5,3 – +7,3 | tốt hơn |
| Mô hình + mua lại − Mua lại món mua gần nhất (không mô hình) | +3,6 | +2,3 – +4,9 | tốt hơn |
| Mô hình + mua lại − Bán chạy 7 ngày trước mốc, kể cả món đã mua | +7,7 | +6,2 – +9,1 | tốt hơn |

### Tuần kiểm tra 16/09–22/09/2020 (kết quả)

Mô hình thấy đến hết 15/09/2020, đoán 7 ngày sau; đánh giá 3.212 khách; K = 10; cấu hình trộn chọn ở tuần kiểm định.

Mô hình xếp hạng học trên 5 tuần từ 12/08 đến 15/09/2020: 16.307 lượt khách, 1.217.966 dòng ứng viên, 12.015 lượt mua trúng ứng viên (28 đặc trưng).

8,5% sản phẩm khách mua trong tuần là món đã mua trước mốc; 5,6% khách chỉ mua lại món cũ.

| Cách gợi ý | Tỷ lệ trúng | Khoảng tin cậy 95% | NDCG@10 | Độ phủ |
|---|---:|---|---:|---:|
| Mô hình + mua lại (6/10 chỗ, món mua trong 28 ngày) | 19,0% | 17,7% – 20,3% | 0,071 | 6,7% |
| Mô hình xếp hạng, chỉ món mới (như website) | 12,9% | 11,8% – 14,1% | 0,034 | 1,7% |
| Mua lại món mua gần nhất (không mô hình) | 14,9% | 13,6% – 16,1% | 0,065 | 22,9% |
| Bán chạy 7 ngày trước mốc, kể cả món đã mua | 11,1% | 10,0% – 12,1% | 0,030 | 0,0% |

| So sánh | Chênh lệch tỷ lệ trúng (điểm %) | Khoảng tin cậy 95% | Kết luận |
|---|---:|---|---|
| Mô hình + mua lại − Mô hình xếp hạng, chỉ món mới (như website) | +6,1 | +5,0 – +7,0 | tốt hơn |
| Mô hình + mua lại − Mua lại món mua gần nhất (không mô hình) | +4,1 | +2,8 – +5,4 | tốt hơn |
| Mô hình + mua lại − Bán chạy 7 ngày trước mốc, kể cả món đã mua | +7,9 | +6,5 – +9,3 | tốt hơn |

Thời gian chạy (sau khi đọc tệp): 822 giây.
