#!/bin/bash
# Phương án dự phòng B: chuẩn bị máy ảo AWS EC2 (Ubuntu 24.04) thay máy ảo Azure làm staging.
# Chạy 1 lần trên máy ảo mới, bằng user "ubuntu" mặc định của AWS:
#   sudo bash cai-dat-may-ao.sh "<khóa công khai SSH của CI, 1 dòng ssh-ed25519 ...>"
# Việc script làm (chạy lại nhiều lần vẫn đúng):
# 1. Cài Docker + Docker Compose (gói của Ubuntu).
# 2. Tạo user "azureuser" giống máy Azure, để job "Deploy staging" và "Rollback staging" trong
#    .github/workflows/ chạy y nguyên, không phải sửa (2 file đó SSH vào azureuser@STAGING_HOST).
#    Cho azureuser dùng Docker, chép khóa SSH của user ubuntu sang và thêm khóa của CI.
# 3. Thêm 2 GB swap (như máy Azure) và tạo thư mục ~azureuser/fashionshop/backup.
# Hướng dẫn đầy đủ: deploy/du-phong/README.md, mục B.
set -euo pipefail

CI_PUBKEY="${1:-}"
if [ -z "$CI_PUBKEY" ]; then
  echo "Thiếu khóa công khai của CI. Cách dùng: sudo bash $0 \"ssh-ed25519 AAAA... ci-staging\"" >&2
  exit 1
fi
if [ "$(id -u)" -ne 0 ]; then
  echo "Chạy bằng sudo." >&2
  exit 1
fi

echo "[1/3] Cài Docker..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q docker.io docker-compose-v2
systemctl enable --now docker

echo "[2/3] Tạo user azureuser..."
id azureuser >/dev/null 2>&1 || useradd -m -s /bin/bash azureuser
usermod -aG docker azureuser
install -d -m 700 -o azureuser -g azureuser /home/azureuser/.ssh
AUTH=/home/azureuser/.ssh/authorized_keys
touch "$AUTH"
# Khóa của chính Mạnh (key pair tạo lúc mở máy ảo) để tự SSH bằng azureuser được.
if [ -f /home/ubuntu/.ssh/authorized_keys ]; then
  while IFS= read -r key; do
    [ -n "$key" ] && { grep -qxF "$key" "$AUTH" || echo "$key" >> "$AUTH"; }
  done < /home/ubuntu/.ssh/authorized_keys
fi
grep -qxF "$CI_PUBKEY" "$AUTH" || echo "$CI_PUBKEY" >> "$AUTH"
chown azureuser:azureuser "$AUTH"
chmod 600 "$AUTH"
install -d -o azureuser -g azureuser /home/azureuser/fashionshop /home/azureuser/fashionshop/backup

echo "[3/3] Swap 2 GB..."
if ! swapon --show | grep -q /swapfile; then
  [ -f /swapfile ] || fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

docker --version
docker compose version
echo "Xong. Tiếp theo: tạo /home/azureuser/fashionshop/.env (mẫu deploy/staging/.env.example) rồi cập nhật GitHub."
