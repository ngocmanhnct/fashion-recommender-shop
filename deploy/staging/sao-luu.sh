#!/bin/bash
# Sao lưu CSDL staging (chạy trong container "backup" của docker-compose.yml, image mongo:8.0).
# - Mỗi ngày lúc BACKUP_AT (giờ Việt Nam) dump CSDL fashionshop thành backup/fashionshop-<ngày-giờ>.archive.gz
#   cạnh docker-compose.yml trên máy ảo; giữ BACKUP_KEEP_DAYS bản mới nhất, xóa bản cũ hơn.
# - Khởi động mà chưa có bản nào trong 24 giờ qua thì dump ngay (máy ảo hay bị tắt lúc 02:30).
# - Dump tay: docker compose exec backup bash /sao-luu.sh now
# mongodump không khóa ghi, web vẫn chạy trong lúc dump; bản ghi đổi đúng vài giây đó có thể lệch nhau
# giữa các collection, nên hẹn vào lúc vắng khách.
# Khôi phục: mục 2 của deploy/staging/README.md.
set -euo pipefail

DIR=/backup
DB=fashionshop
KEEP=${BACKUP_KEEP_DAYS:-7}
AT=${BACKUP_AT:-02:30}

dump() {
  local file
  file="$DIR/$DB-$(date +%Y%m%d-%H%M%S).archive.gz"
  # Ghi ra file tạm rồi mới đổi tên: dump hỏng giữa chừng không để lại file trông như bản tốt.
  mongodump --quiet --config="$CONFIG" --host=mongo -u root --authenticationDatabase=admin \
    --db="$DB" --gzip --archive="$file.tmp"
  mv "$file.tmp" "$file"
  echo "$(date '+%F %T') Đã sao lưu $(basename "$file") ($(du -h "$file" | cut -f1))"
  # Giữ KEEP bản mới nhất (đếm theo số bản, không theo ngày: máy ảo tắt nhiều ngày vẫn còn bản cũ).
  ls -1t "$DIR"/"$DB"-*.archive.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f
  rm -f "$DIR"/*.tmp
}

mkdir -p "$DIR"
# Mật khẩu để trong file cấu hình chỉ chủ đọc được, không ghi trên dòng lệnh (lệnh ps thấy).
CONFIG=$(mktemp)
trap 'rm -f "$CONFIG"' EXIT
printf 'password: "%s"\n' "$MONGO_ROOT_PASSWORD" > "$CONFIG"

if [ "${1:-}" = "now" ]; then
  dump
  exit 0
fi

if [ -z "$(find "$DIR" -name "$DB-*.archive.gz" -mmin -1440 2>/dev/null)" ]; then
  dump || echo "$(date '+%F %T') Sao lưu lỗi, thử lại vào lần hẹn sau"
fi

while true; do
  next=$(date -d "today $AT" +%s)
  now=$(date +%s)
  [ "$next" -le "$now" ] && next=$(date -d "tomorrow $AT" +%s)
  echo "$(date '+%F %T') Lần sao lưu tiếp theo: $(date -d "@$next" '+%F %T')"
  sleep $((next - now))
  dump || echo "$(date '+%F %T') Sao lưu lỗi, thử lại vào lần hẹn sau"
done
