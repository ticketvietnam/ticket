#!/usr/bin/env bash
# Sao lưu PostgreSQL: backup.sh [nhãn]. Chạy hằng ngày bằng Scheduled Tasks của Plesk.
# Giữ các bản trong 30 ngày ở ./backups. Nếu đã cấu hình rclone remote "r2", đẩy thêm lên Cloudflare R2.
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
export TAG="${TAG:-$(cat .current_tag)}"

LABEL="${1:-daily}"
FILE="backups/tvn-$(date +%Y%m%d-%H%M%S)-$LABEL.sql.gz"
mkdir -p backups
docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner | gzip > "$FILE"
chmod 600 "$FILE"
echo "Đã sao lưu: $FILE"

# Xóa bản sao lưu cục bộ cũ hơn 30 ngày (bản trên R2 giữ theo lifecycle rule của bucket).
find backups -maxdepth 1 -name 'tvn-*.sql.gz' -mtime +30 -delete

if command -v rclone >/dev/null && rclone listremotes | grep -q '^r2:'; then
  rclone copy "$FILE" r2:ticketvietnam-backups/
  echo "Đã đẩy lên R2"
fi
