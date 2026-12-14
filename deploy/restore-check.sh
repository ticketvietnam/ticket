#!/usr/bin/env bash
# Diễn tập khôi phục: restore-check.sh [tệp .sql.gz] (mặc định bản mới nhất trong ./backups).
# Nạp bản sao lưu vào một PostgreSQL tạm (container dùng xong xóa), đếm đơn hàng và thanh toán.
# Không đụng tới cơ sở dữ liệu đang chạy. Nên chạy mỗi tháng và sau khi đổi cấu trúc dữ liệu.
set -euo pipefail
cd "$(dirname "$0")"
FILE="${1:-$(ls -1t backups/tvn-*.sql.gz 2>/dev/null | head -1)}"
[ -n "$FILE" ] && [ -f "$FILE" ] || { echo "Không tìm thấy bản sao lưu"; exit 1; }

NAME="tvn-restore-check-$$"
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=check -e POSTGRES_DB=check postgres:17-alpine >/dev/null
for _ in $(seq 1 30); do docker exec "$NAME" pg_isready -U postgres -d check >/dev/null 2>&1 && break; sleep 1; done

echo "== Nạp $FILE"
gunzip -c "$FILE" | docker exec -i "$NAME" psql -q -v ON_ERROR_STOP=1 -U postgres -d check >/dev/null
docker exec "$NAME" psql -U postgres -d check -At -c \
  "select 'Đơn hàng: ' || count(*) from \"FlightOrder\" union all
   select 'Thanh toán: ' || count(*) from \"Payment\" union all
   select 'Migration cuối: ' || coalesce(max(migration_name),'?') from _prisma_migrations"
echo "Khôi phục thử thành công."
