# Phương án dự phòng khi hết credit Azure

Staging hiện chạy trên máy ảo Azure for Students (`deploy/staging/`). Credit 100 USD dùng khoảng
1,5 USD/ngày khi máy bật 24/7; hết credit thì Azure dừng máy và website staging không vào được.
Thư mục này chuẩn bị sẵn 2 cách thay thế, **chưa chạy**, chỉ dùng khi cần:

| | A. Chạy trên máy Windows của mình | B. Máy ảo AWS EC2 |
|---|---|---|
| Chi phí | 0 đồng | Trừ vào credit tài khoản AWS mới (100 USD lúc đăng ký, thêm tối đa 100 USD khi làm nhiệm vụ) |
| Link | `https://<chữ ngẫu nhiên>.trycloudflare.com`, **đổi mỗi lần chạy** | Cố định, vd `https://13-212-10-5.sslip.io` |
| CI tự deploy sau merge | Không (chạy bản code đang có trên máy) | Có, như staging Azure |
| Chuẩn bị | 5 phút, lần đầu build 10–15 phút | Khoảng 1 giờ (tạo tài khoản, thẻ, máy ảo) |
| Hợp với | Buổi báo cáo, buổi bảo vệ, demo cho GVHD | Cần link chạy liên tục nhiều ngày, giám sát UptimeRobot |

**Đề xuất:** dùng A cho buổi báo cáo và bảo vệ. Chỉ làm B nếu Khoa hay GVHD cần link staging chạy
liên tục.

> **Từ 23/12/2026 hệ thống dùng MongoDB.** Bản sao lưu `.sql.gz` lấy trước ngày này là của MySQL, không nạp được vào
> bản hiện tại. Cần lấy bản mới (`.archive.gz`) sau khi staging đã chuyển sang MongoDB, hoặc dùng danh mục mẫu kèm
> dữ liệu mô phỏng.

**Bản sao lưu CSDL staging (MySQL, bản cũ):** đã lấy về máy ngày 15/12/2026 theo mục 0 (`D:\fashionshop-sao-luu\`,
file `fashionshop-20261215-075615.sql.gz` và `staging.env`). Có bản này thì A hay B đều có đúng dữ
liệu đang demo (tài khoản demo, đơn hàng, nhóm khách). Muốn bản mới hơn thì làm lại mục 0 khi Azure
còn credit.

---

## 0. Lấy bản sao lưu CSDL từ staging về máy

1. Azure Portal → máy ảo `fashionshop-staging` → **Start**. Chờ 1–2 phút.
2. Trong cmd trên máy Windows:

```bat
set KEY=%USERPROFILE%\.ssh\fashionshop-staging_key.pem
set VM=azureuser@fashionshop-staging.eastasia.cloudapp.azure.com
ssh -i "%KEY%" %VM% "cd fashionshop && docker compose exec -T backup bash /sao-luu.sh now && ls -1t backup | head -1"
```

Dòng cuối in tên file mới nhất, vd `fashionshop-20261224-023000.archive.gz`. Chép về:

```bat
mkdir D:\fashionshop-sao-luu
scp -i "%KEY%" %VM%:fashionshop/backup/fashionshop-20261224-023000.archive.gz D:\fashionshop-sao-luu\
scp -i "%KEY%" %VM%:fashionshop/.env D:\fashionshop-sao-luu\staging.env
```

File `staging.env` chứa secret của staging (mật khẩu, JWT, VNPay, Gmail). Chỉ để ở
`D:\fashionshop-sao-luu\`, **không** chép vào thư mục repo, không gửi ai. Phương án B dùng lại nó.

3. Azure Portal → **Stop** máy ảo (nhớ Pause 2 monitor UptimeRobot nếu đang chạy).

Nếu Azure đã hết credit, không lấy được bản này: A và B vẫn chạy, chỉ là CSDL mới (tự nạp 4.212
sản phẩm H&M) và cần sinh lại dữ liệu mô phỏng (mục A.4).

---

## A. Chạy trên máy Windows + Cloudflare Quick Tunnel

Cả website chạy bằng Docker Desktop trên máy mình. Container `cloudflared` mở 1 đường hầm (tunnel)
tới Cloudflare và nhận 1 link https công khai; ai mở link đó là vào web đang chạy trên máy mình.
Không cần tài khoản Cloudflare, không cần mở cổng modem.

File trong `may-ca-nhan/`:

| File | Việc |
|---|---|
| `docker-compose.yml` | 6 container: mongo, ml-service, backend, frontend, caddy (cổng 8088), cloudflared. Tên dự án `fashionshop-demo`, CSDL riêng, **không đụng CSDL máy dev** |
| `Caddyfile` | Ghép frontend và backend vào 1 địa chỉ, giống staging |
| `chay-demo.bat` | Mở tunnel, lấy link, build và chạy cả web, in link, mở trình duyệt |
| `dung-demo.bat` | Dừng tất cả, giữ dữ liệu |
| `nap-sao-luu.bat` | Nạp bản sao lưu `.archive.gz` (mục 0) vào CSDL của bản demo |

### A.1 Lần đầu

1. Mở Docker Desktop. Tắt cụm Docker của máy dev nếu đang chạy (đỡ tốn RAM):
   `docker compose down` ở `D:\fashion-recommender-shop` (không có `-v`, dữ liệu dev vẫn giữ).
2. Kiểm tra `D:\fashion-recommender-shop\.env` có `JWT_SECRET`,
   `ADMIN_EMAIL`, `ADMIN_PASSWORD` (bản demo đọc chính file này). Muốn giống hệt staging thì lấy các
   giá trị trong `staging.env` (mục 0) điền vào.
3. Có bản sao lưu thì nạp trước (cmd):

```bat
cd /d D:\fashion-recommender-shop\deploy\du-phong\may-ca-nhan
nap-sao-luu.bat D:\fashionshop-sao-luu\fashionshop-20261224-023000.archive.gz
```

   (Đường dẫn file theo chỗ mình đã chép ở mục 0.) Lần đầu script tải image MongoDB, mất 1–2 phút.

4. Bấm đúp `chay-demo.bat`. Lần đầu build 3 image mất 10–15 phút; các lần sau khoảng 1–2 phút.
   Xong thì cửa sổ in:

```
 Website đang chạy:
   Công khai : https://abc-def-ghi.trycloudflare.com
   Trên máy  : http://localhost:8088
```

   Link cũng lưu ở `may-ca-nhan\link-demo.txt` (file này không commit).

### A.2 Mỗi lần demo

- Trước buổi demo khoảng 15 phút: chạy `chay-demo.bat`, mở link trên điện thoại (4G) để chắc người
  ngoài vào được, rồi gửi link cho GVHD.
- Trong lúc demo: cắm sạc, tắt chế độ ngủ của máy (Settings → System → Power → Sleep: Never).
  Máy ngủ là tunnel đứt.
- Xong: `dung-demo.bat`.
- Link đổi mỗi lần chạy lại `chay-demo.bat`. Link chết giữa chừng thì chạy lại file này và gửi
  link mới.
- Code sửa sau đó (git pull) thì lần chạy sau tự build lại, không cần lệnh khác.

### A.3 Thanh toán VNPay khi chạy bằng tunnel

- **Link quay về (Return URL):** `chay-demo.bat` tự đặt `VNPAY_RETURN_URL = <link tunnel>/payment/vnpay-return`,
  nên sau khi trả tiền trên trang VNPay, khách được đưa về đúng web đang chạy. Trang này gọi backend
  xử lý kết quả (`PaymentService.handleCallback`), đơn chuyển sang Đã thanh toán ngay cả khi không có IPN.
- **IPN:** địa chỉ IPN khai cố định trong trang quản trị VNPay (đang trỏ về tên miền staging Azure).
  Link tunnel đổi mỗi lần nên không khai IPN theo nó được: khi chạy bằng tunnel, VNPay gọi IPN về
  staging (đang tắt) và không tới máy mình. Hệ quả duy nhất: nếu khách trả tiền xong mà **đóng tab
  trước khi quay về** web thì đơn không tự chuyển sang Đã thanh toán; sau 30 phút đơn tự hủy như
  đơn chưa trả. Khi demo thì cứ để trang tự quay về là đủ.
- Mã website VNPay: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` vẫn lấy từ `.env`. Từ 17/12/2026
  (PR #216) backend dùng môi trường test mới `sandbox.vnpaytest.vn`; mã đăng ký trên trang cũ
  `sandbox.vnpayment.vn` báo lỗi 71 (lỗi gặp ngày 14/12). Chưa có mã cho môi trường mới thì demo
  bằng COD.
- Email quên mật khẩu: link trong email dùng `FRONTEND_URL = <link tunnel>`, chỉ đúng trong lần
  chạy đó.

### A.4 Không có bản sao lưu: sinh lại dữ liệu mô phỏng

CSDL mới chỉ có sản phẩm H&M và tài khoản admin. Sinh 300 khách mô phỏng + 6 tài khoản demo
(`demo.vip@mophong.test`...) sau khi `chay-demo.bat` đã chạy xong (cmd):

```bat
cd /d D:\fashion-recommender-shop\deploy\du-phong\may-ca-nhan
docker compose --env-file ..\..\..\.env exec -e SIM_DEMO_PASSWORD=<mật khẩu demo, ít nhất 8 ký tự> ml-service uv run --no-sync python -m app.simulation
```

Gợi ý và phân nhóm tự tính lại trong vài phút sau đó (tiến trình lấy việc của ml-service).

### A.5 Lệnh xem khi có lỗi (cmd, trong `may-ca-nhan\`)

```bat
docker compose -p fashionshop-demo ps
docker compose -p fashionshop-demo logs --tail 100 backend
docker compose -p fashionshop-demo logs cloudflared
```

Xóa hẳn dữ liệu bản demo (không đụng máy dev): `docker compose -p fashionshop-demo down -v`.

### Giới hạn của Quick Tunnel

Theo trang của Cloudflare: tối đa 200 request đồng thời, không hỗ trợ Server-Sent Events, không cam
kết thời gian chạy, chỉ dành cho thử nghiệm. Web này không dùng SSE (trang chủ hỏi lại mỗi 2,5 giây)
và buổi demo chỉ vài người xem nên đủ dùng. Link cố định thì phải có tên miền riêng trỏ về
Cloudflare (named tunnel), không cần cho buổi bảo vệ.

---

## B. Máy ảo AWS EC2 thay máy Azure

Giữ nguyên cách staging đang chạy: CI build image, SSH vào máy ảo, `docker compose pull` + `up`,
Caddy tự xin HTTPS. Chỉ đổi máy ảo và 4 giá trị trong GitHub. `docker-compose.yml`, `Caddyfile`,
`ci.yml`, `rollback.yml` **không sửa**: script `aws/cai-dat-may-ao.sh` tạo sẵn user `azureuser`
trên máy AWS cho khớp.

### Điều khoản AWS (kiểm tra ngày 14/12/2026)

- Tài khoản AWS **mới** (tạo từ 15/07/2025) được 100 USD credit lúc đăng ký và thêm tối đa 100 USD
  khi làm các nhiệm vụ làm quen (vd chạy thử EC2, đặt Budget).
- Chọn **Free plan**: không bao giờ bị trừ tiền thẻ; tài khoản tự đóng sau 6 tháng hoặc khi hết
  credit (cái nào tới trước), trừ khi tự nâng lên Paid plan. Đăng ký vẫn cần thẻ Visa/Mastercard
  (thẻ ghi nợ quốc tế được) để xác minh.
- Loại máy được dùng với Free plan (tài khoản mới): `t3.micro`, `t3.small`, `t4g.micro`,
  `t4g.small`, `c7i-flex.large`, `m7i-flex.large`. **Không có `t3.medium`.** Chọn:
  - `c7i-flex.large` (2 vCPU, 4 GB): giống máy Azure hiện tại, cấu hình staging đã chỉnh cho 4 GB.
  - `m7i-flex.large` (2 vCPU, 8 GB) nếu muốn dư RAM. Giá tham khảo ở Singapore khoảng 0,12 USD/giờ
    (≈ 2,9 USD/ngày nếu bật 24/7, tức 100 USD chạy liên tục khoảng 1 tháng).
  - Không dùng `t3.small` (2 GB): backend, ml-service, MongoDB cộng lại không đủ.
- Trước khi tạo máy, xem lại danh sách loại máy ở trang Free Tier của AWS và chạy
  `aws ec2 describe-instance-types --filters Name=free-tier-eligible,Values=true` (CloudShell) vì
  AWS có thể đổi.
- Như Azure: **Stop** máy khi không dùng để đỡ tốn credit. Elastic IP (IP cố định) cũng tính phí
  nhỏ theo giờ, trừ vào credit.

### B.1 Tạo máy ảo (AWS Console)

1. Region: **Asia Pacific (Singapore) ap-southeast-1** (gần Việt Nam).
2. EC2 → Launch instance:
   - Tên `fashionshop-staging`, AMI **Ubuntu Server 24.04 LTS** (x86_64).
   - Instance type `c7i-flex.large` (hoặc `m7i-flex.large`).
   - Key pair: Create new, kiểu ED25519, định dạng `.pem`, tên `fashionshop-aws`. File tải về chép vào
     `%USERPROFILE%\.ssh\fashionshop-aws.pem`.
   - Network: Allow SSH (22), HTTP (80), HTTPS (443) from Anywhere.
   - Storage: 30 GB gp3.
3. EC2 → Elastic IPs → Allocate → Associate với máy vừa tạo. Ghi lại IP, vd `13.212.10.5`.
4. Tên miền: dùng dịch vụ miễn phí sslip.io, thay dấu chấm của IP bằng gạch ngang:
   `13-212-10-5.sslip.io` (tự trỏ về `13.212.10.5`, không cần đăng ký). Caddy xin chứng chỉ Let's
   Encrypt cho tên này như với tên miền Azure; nếu Let's Encrypt từ chối (giới hạn số chứng chỉ của
   sslip.io), Caddy tự thử ZeroSSL.

### B.2 Cài đặt máy ảo

Tạo 1 cặp khóa SSH mới cho CI (cmd, trên máy Windows):

```bat
ssh-keygen -t ed25519 -N "" -C ci-staging -f %USERPROFILE%\.ssh\ci-staging-aws
type %USERPROFILE%\.ssh\ci-staging-aws.pub
```

Chép script lên máy ảo rồi chạy, dán nguyên dòng `ssh-ed25519 ... ci-staging` vừa in vào chỗ `<...>`:

```bat
set KEY=%USERPROFILE%\.ssh\fashionshop-aws.pem
scp -i "%KEY%" D:\fashion-recommender-shop\deploy\du-phong\aws\cai-dat-may-ao.sh ubuntu@13.212.10.5:
ssh -i "%KEY%" ubuntu@13.212.10.5 "sudo bash cai-dat-may-ao.sh '<dòng ssh-ed25519 ... ci-staging>'"
```

Windows báo file `.pem` "permissions too open" thì chạy 1 lần:
`icacls "%KEY%" /inheritance:r /grant:r "%USERNAME%:R"`.

Tạo file `.env` trên máy ảo (lấy `staging.env` ở mục 0, sửa dòng `STAGING_DOMAIN`):

```bat
scp -i "%KEY%" D:\fashionshop-sao-luu\staging.env azureuser@13.212.10.5:fashionshop/.env
ssh -i "%KEY%" azureuser@13.212.10.5 "sed -i 's/^STAGING_DOMAIN=.*/STAGING_DOMAIN=13-212-10-5.sslip.io/' fashionshop/.env && chmod 600 fashionshop/.env"
```

Không có `staging.env` thì tạo tay theo mẫu `deploy/staging/.env.example`
(`ssh ... azureuser@13.212.10.5`, rồi `nano ~/fashionshop/.env`).

### B.3 Cập nhật GitHub (Settings → Environments → staging)

| Tên | Loại | Giá trị mới |
|---|---|---|
| `STAGING_HOST` | Variable | `13.212.10.5` |
| `STAGING_DOMAIN` | Variable | `13-212-10-5.sslip.io` |
| `STAGING_SSH_KEY` | Secret | Toàn bộ nội dung file `%USERPROFILE%\.ssh\ci-staging-aws` (khóa riêng, không phải `.pub`), mở bằng Notepad rồi chép |
| `STAGING_SSH_KNOWN_HOSTS` | Secret | Kết quả của `ssh-keyscan -t ed25519 13.212.10.5` (1 dòng) |

Rồi tab Actions → workflow **CI** → Run workflow (nhánh `main`). Job "Deploy staging" build image
với tên miền mới (frontend đóng cứng tên miền lúc build), chép cấu hình sang máy AWS, khởi động,
chờ `/actuator/health` trả UP. Lần đầu nạp danh mục mẫu mất vài phút.

### B.4 Nạp bản sao lưu, việc còn lại

1. Có bản sao lưu: chép vào `~/fashionshop/backup/` trên máy AWS rồi làm theo mục 2 của
   `deploy/staging/README.md` (thay `<IP>`, tên miền theo máy mới):

```bat
scp -i "%KEY%" D:\fashionshop-sao-luu\fashionshop-20261224-023000.archive.gz azureuser@13.212.10.5:fashionshop/backup/
```

2. VNPay môi trường test (`sandbox.vnpaytest.vn`, trang quản trị của mã website đang dùng): đổi IPN URL thành
   `https://13-212-10-5.sslip.io/api/payments/vnpay/ipn`. Return URL tự đúng theo `STAGING_DOMAIN`.
3. UptimeRobot: sửa URL 2 monitor sang tên miền mới.
4. `README.md` ở gốc repo (dòng Staging) và tài liệu nộp Khoa nhắc link staging: đổi sang link mới.
5. Azure: khi đã chạy ổn trên AWS thì không cần làm gì thêm; hết credit Azure tự dừng, không tính tiền.

### Nguồn

- AWS Free Tier: https://aws.amazon.com/free/ và câu hỏi thường gặp https://aws.amazon.com/free/faqs/
- Loại máy EC2 theo Free Tier: https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html
- Cloudflare Quick Tunnel: https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/
