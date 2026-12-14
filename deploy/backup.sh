#!/usr/bin/env bash
# Sao lưu PostgreSQL: backup.sh [nhãn]. deploy.sh gọi trước mỗi lần triển khai; cron chạy hằng ngày.
# Giữ các bản trong 30 ngày ở ./backups. Khi .env có R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
# R2_BUCKET thì đẩy thêm lên Cloudflare R2 (qua image rclone, không cần cài gì trên server).
# Lỗi đẩy R2 không làm hỏng bản sao lưu cục bộ hay bước triển khai, chỉ báo Telegram.
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
export TAG="${TAG:-$(cat .current_tag)}"

notify() {
  if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_CHAT_ID:-}" ]; then
    curl -fsS -m 15 -o /dev/null "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" --data-urlencode "text=$1" || true
  fi
}

LABEL="${1:-daily}"
FILE="backups/tvn-$(date +%Y%m%d-%H%M%S)-$LABEL.sql.gz"
mkdir -p backups
if ! docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner | gzip > "$FILE"; then
  rm -f "$FILE"
  notify "🛑 Sao lưu cơ sở dữ liệu thất bại ($LABEL) trên $(hostname)"
  exit 1
fi
chmod 600 "$FILE"
echo "Đã sao lưu: $FILE ($(du -h "$FILE" | cut -f1))"

# Xóa bản sao lưu cục bộ cũ hơn 30 ngày (bản trên R2 giữ theo lifecycle rule của bucket).
find backups -maxdepth 1 -name 'tvn-*.sql.gz' -mtime +30 -delete

if [ -n "${R2_ACCOUNT_ID:-}" ] && [ -n "${R2_ACCESS_KEY_ID:-}" ] && [ -n "${R2_SECRET_ACCESS_KEY:-}" ] && [ -n "${R2_BUCKET:-}" ]; then
  if docker run --rm -v "$PWD/backups:/data:ro" \
      -e RCLONE_CONFIG_R2_TYPE=s3 -e RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
      -e RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" \
      -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
      -e RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com" \
      -e RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true \
      rclone/rclone:1 copy "/data/$(basename "$FILE")" "r2:${R2_BUCKET}/" >/dev/null; then
    echo "Đã đẩy lên R2: ${R2_BUCKET}/$(basename "$FILE")"
  else
    notify "⚠️ Sao lưu đã lưu trên server nhưng KHÔNG đẩy được lên R2 ($LABEL)"
    echo "!! Không đẩy được lên R2"
  fi
elif command -v rclone >/dev/null && rclone listremotes | grep -q '^r2:'; then
  rclone copy "$FILE" r2:ticketvietnam-backups/ && echo "Đã đẩy lên R2"
fi
