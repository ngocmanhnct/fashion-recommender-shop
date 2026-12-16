# Đánh giá trên dữ liệu H&M, tính cả sản phẩm mua lại

Số phụ, khác cách đo chính (ket-qua.md, chỉ sản phẩm mới): ở đây trúng = ít nhất 1 trong 10 sản phẩm gợi ý được mua trong 7 ngày sau mốc, KỂ CẢ món khách đã mua trước đó (như cách chấm của cuộc thi H&M). Khách đánh giá: khách có lịch sử mua và mua bất kỳ món nào trong tuần. Mô hình xếp hạng học y như website (chỉ món mới); "Mô hình + mua lại" đặt vài món khách mua gần nhất lên đầu rồi lấp bằng gợi ý của mô hình. Website hiện không gợi ý lại món đã mua.

## Dữ liệu

Mẫu 100,0% khách (8 ký tự đầu của mã khách đổi sang số, chia 1000 dư nhỏ hơn 1000). Từ 20/09/2018 đến 22/09/2020: 1.362.281 khách, 9.174.457 đơn (khách, ngày, kênh), 31.788.324 lượt mua, 46.834 sản phẩm; 67,2% khách có từ 2 đơn, trung bình 6,7 đơn mỗi khách; 98,8% khách có tuổi.

Loại hàng nhiều lượt mua nhất (product_type_name, 10 loại đầu):

| Loại hàng | Lượt mua | Tỷ lệ |
|---|---:|---:|
| Trousers | 4.217.017 | 13,3% |
| Dress | 3.238.428 | 10,2% |
| Sweater | 2.783.274 | 8,8% |
| T-shirt | 2.203.750 | 6,9% |
| Top | 1.583.408 | 5,0% |
| Blouse | 1.504.868 | 4,7% |
| Vest top | 1.414.101 | 4,4% |
| Bra | 1.335.233 | 4,2% |
| Shorts | 1.152.513 | 3,6% |
| Bikini top | 1.126.202 | 3,5% |

## Gợi ý sản phẩm, tính cả mua lại

### Tuần kiểm định 09/09–15/09/2020

Đánh giá 10.000 khách. Tuần này chỉ dùng để chọn số chỗ dành cho món mua lại, không phải kết quả.

Mô hình xếp hạng học trên 5 tuần từ 05/08 đến 08/09/2020: 50.000 lượt khách, 3.642.093 dòng ứng viên, 38.046 lượt mua trúng ứng viên (28 đặc trưng).

8,9% sản phẩm khách mua trong tuần là món đã mua trước mốc; 5,5% khách chỉ mua lại món cũ.

Thử các cấu hình trộn (5 cấu hình tốt nhất):

| Cấu hình | Tỷ lệ trúng |
|---|---:|
| Mô hình + mua lại (8/10 chỗ, món mua trong 28 ngày) | 19,7% |
| Mô hình + mua lại (10/10 chỗ, món mua trong 28 ngày) | 19,7% |
| Mô hình + mua lại (6/10 chỗ, món mua trong 28 ngày) | 19,7% |
| Mô hình + mua lại (4/10 chỗ, mọi món đã mua) | 19,2% |
| Mô hình + mua lại (4/10 chỗ, món mua trong 28 ngày) | 19,1% |

| Cách gợi ý | Tỷ lệ trúng | Khoảng tin cậy 95% | NDCG@10 | Độ phủ |
|---|---:|---|---:|---:|
| Mô hình + mua lại (8/10 chỗ, món mua trong 28 ngày) | 19,7% | 19,0% – 20,5% | 0,073 | 10,5% |
| Mô hình xếp hạng, chỉ món mới (như website) | 13,5% | 12,9% – 14,2% | 0,038 | 2,1% |
| Mua lại món mua gần nhất (không mô hình) | 15,2% | 14,5% – 16,0% | 0,063 | 29,0% |
| Bán chạy 7 ngày trước mốc, kể cả món đã mua | 11,6% | 11,0% – 12,3% | 0,032 | 0,0% |

| So sánh | Chênh lệch tỷ lệ trúng (điểm %) | Khoảng tin cậy 95% | Kết luận |
|---|---:|---|---|
| Mô hình + mua lại − Mô hình xếp hạng, chỉ món mới (như website) | +6,2 | +5,6 – +6,8 | tốt hơn |
| Mô hình + mua lại − Mua lại món mua gần nhất (không mô hình) | +4,5 | +3,8 – +5,2 | tốt hơn |
| Mô hình + mua lại − Bán chạy 7 ngày trước mốc, kể cả món đã mua | +8,1 | +7,2 – +9,0 | tốt hơn |

### Tuần kiểm tra 16/09–22/09/2020 (kết quả)

Mô hình thấy đến hết 15/09/2020, đoán 7 ngày sau; đánh giá 10.000 khách; K = 10; cấu hình trộn chọn ở tuần kiểm định.

Mô hình xếp hạng học trên 5 tuần từ 12/08 đến 15/09/2020: 50.000 lượt khách, 3.644.697 dòng ứng viên, 37.767 lượt mua trúng ứng viên (28 đặc trưng).

8,9% sản phẩm khách mua trong tuần là món đã mua trước mốc; 5,9% khách chỉ mua lại món cũ.

| Cách gợi ý | Tỷ lệ trúng | Khoảng tin cậy 95% | NDCG@10 | Độ phủ |
|---|---:|---|---:|---:|
| Mô hình + mua lại (8/10 chỗ, món mua trong 28 ngày) | 20,9% | 20,1% – 21,7% | 0,078 | 10,1% |
| Mô hình xếp hạng, chỉ món mới (như website) | 14,8% | 14,1% – 15,5% | 0,043 | 2,1% |
| Mua lại món mua gần nhất (không mô hình) | 15,1% | 14,3% – 15,8% | 0,063 | 29,3% |
| Bán chạy 7 ngày trước mốc, kể cả món đã mua | 11,9% | 11,2% – 12,5% | 0,031 | 0,0% |

| So sánh | Chênh lệch tỷ lệ trúng (điểm %) | Khoảng tin cậy 95% | Kết luận |
|---|---:|---|---|
| Mô hình + mua lại − Mô hình xếp hạng, chỉ món mới (như website) | +6,1 | +5,4 – +6,7 | tốt hơn |
| Mô hình + mua lại − Mua lại món mua gần nhất (không mô hình) | +5,8 | +5,1 – +6,6 | tốt hơn |
| Mô hình + mua lại − Bán chạy 7 ngày trước mốc, kể cả món đã mua | +9,0 | +8,2 – +9,9 | tốt hơn |

Thời gian chạy (sau khi đọc tệp): 6.177 giây.
