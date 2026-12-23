# Staging: sao lưu, khôi phục, quay về bản cũ

Cấu hình trong thư mục này chạy trên máy ảo Azure (`~/fashionshop/`). Job CI `Deploy staging`
chép `docker-compose.yml`, `Caddyfile`, `sao-luu.sh` sang máy ảo sau mỗi lần merge vào `main`.
Các lệnh dưới đây chạy trên máy ảo, trong thư mục `~/fashionshop`.

## 1. Sao lưu CSDL

Container `backup` (script `sao-luu.sh`) tự sao lưu:

- Mỗi ngày lúc 02:30 giờ Việt Nam, dump CSDL `fashionshop` thành
  `~/fashionshop/backup/fashionshop-<ngày>-<giờ>.archive.gz`.
- Khởi động mà chưa có bản nào trong 24 giờ qua thì dump ngay (máy ảo hay tắt lúc 02:30).
- Giữ 7 bản mới nhất, xóa bản cũ hơn. Đổi bằng `BACKUP_AT`, `BACKUP_KEEP_DAYS` trong `docker-compose.yml`.
- `mongodump` không khóa ghi, web vẫn chạy trong lúc sao lưu. Dữ liệu ghi đúng vài giây đó có thể lệch nhau giữa
  các collection, nên hẹn lúc vắng khách.

```bash
ls -lh backup/                                 # các bản đã có
docker compose logs backup                     # giờ sao lưu, lỗi nếu có
docker compose exec backup bash /sao-luu.sh now   # sao lưu ngay (vd trước khi demo)
```

Bản sao lưu nằm trên cùng máy ảo: mất máy ảo là mất luôn. Trước buổi demo hay bảo vệ, chép 1 bản
về máy mình (chạy trên máy Windows, cmd):

```bat
scp -i "%USERPROFILE%\.ssh\fashionshop-staging_key.pem" azureuser@<IP>:fashionshop/backup/<tên file>.archive.gz .
```

## 2. Khôi phục CSDL từ bản sao lưu

Khôi phục **ghi đè toàn bộ** dữ liệu hiện tại (đơn hàng, tài khoản... sau thời điểm sao lưu sẽ mất).

```bash
cd ~/fashionshop
FILE=backup/fashionshop-20261105-023000.archive.gz      # chọn bản cần khôi phục

docker compose exec backup bash /sao-luu.sh now     # 1. sao lưu bản hiện tại phòng khi cần quay lại
docker compose stop backend ml-service              # 2. dừng 2 service đang ghi CSDL

# 3. Xóa CSDL cũ rồi nạp bản sao lưu (mật khẩu đọc từ biến trong container)
docker compose exec -T mongo sh -c 'mongosh --quiet -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin fashionshop --eval "db.dropDatabase()"'
docker compose exec -T mongo sh -c 'mongorestore --gzip --archive --nsInclude="fashionshop.*" -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' < "$FILE"

docker compose start ml-service backend             # 4. chạy lại
curl -s https://<tên miền staging>/actuator/health  # 5. phải ra "UP"
```

Đã thử trên máy dev (23/12/2026) với đúng `docker-compose.yml` này: sao lưu, xóa CSDL, khôi phục, dữ liệu và
chỉ mục trở lại đủ. Bản sao lưu `.sql.gz` của thời MySQL không nạp được vào MongoDB.

## 3. Quay staging về bản cũ (rollback)

Khi bản vừa merge làm staging lỗi:

1. Mở tab **Actions** của repo, chọn workflow **Rollback staging**, bấm **Run workflow** (nhánh `main`).
2. Nhập mã commit của bản chạy tốt trước đó (7 ký tự đầu là đủ). Lấy ở lịch sử job
   `Deploy staging` hoặc `git log --oneline main`.
3. Workflow kiểm tra commit nằm trên `main` và image của nó còn trên GHCR, rồi chạy lại đúng các
   image đó trên máy ảo (không build lại), chờ `/actuator/health` trả `UP`.

Sau đó sửa lỗi bằng PR như thường; lần merge kế tiếp tự deploy bản mới nhất.

**CSDL khi rollback:** MongoDB không có bước hạ lược đồ. Bản cũ chạy được với dữ liệu mới khi các thay đổi sau nó chỉ
thêm trường hoặc collection. Nếu có đổi tên hay xóa trường, rollback xong phải khôi phục luôn bản sao lưu CSDL
trước lần deploy lỗi (mục 2). Không quay về được commit còn dùng Spring Boot + MySQL (workflow tự từ chối).

Cách thủ công, không qua GitHub (trên máy ảo):

```bash
cd ~/fashionshop && export IMAGE_TAG=<mã commit đầy đủ 40 ký tự>
docker compose pull -q && docker compose up -d
```

(Máy ảo cần đăng nhập GHCR trước: `docker login ghcr.io` bằng token có quyền `read:packages`.)

## 4. Chuyển máy ảo từ MySQL sang MongoDB (làm 1 lần)

Làm **trước khi** merge bản Express + MongoDB vào `main`, nếu không job deploy sẽ đỏ:

1. Sao lưu MySQL lần cuối nếu còn cần xem lại dữ liệu cũ: `docker compose exec backup bash /sao-luu.sh now`,
   rồi chép file về máy. Dữ liệu cũ không chuyển sang MongoDB: hệ thống bắt đầu từ danh mục mẫu.
2. Thêm vào `~/fashionshop/.env` dòng `MONGO_ROOT_PASSWORD=<chuỗi>`, sinh bằng `openssl rand -hex 24`.
   Giữ `JWT_SECRET`, `ADMIN_*`, `VNPAY_*`, `MAIL_*`; bỏ được `MYSQL_ROOT_PASSWORD`.
3. Merge. Container MySQL cũ tự bị gỡ, volume `fashionshop_mysql_data` vẫn còn. Khi chắc chắn không cần nữa thì
   xóa tay: `docker volume rm fashionshop_mysql_data`.
4. Muốn có khách demo: chạy dữ liệu mô phỏng (`ml-service/README.md`).
