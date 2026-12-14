#!/usr/bin/env bash
# Gọi từ GitHub Actions: deploy.sh <TAG>
# Sao lưu -> kéo image -> migrate -> chạy bản mới -> kiểm tra /api/health -> lỗi thì quay về bản cũ.
set -euo pipefail
cd "$(dirname "$0")"

NEW_TAG="${1:?Thiếu TAG}"
PREV_TAG="$(cat .current_tag 2>/dev/null || true)"
mkdir -p backups

if [ -n "$PREV_TAG" ]; then
  echo "== Sao lưu trước khi triển khai"
  TAG="$PREV_TAG" ./backup.sh "pre-$NEW_TAG"
fi

export TAG="$NEW_TAG"
echo "== Kéo image $TAG"
docker compose pull app worker migrate

echo "== Migrate cơ sở dữ liệu"
docker compose up -d db
docker compose --profile migrate run --rm migrate

echo "== Chạy bản mới"
docker compose up -d app worker

echo "== Kiểm tra sức khỏe"
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3000/api/health >/dev/null; then
    echo "$NEW_TAG" > .current_tag
    echo "Triển khai thành công: $NEW_TAG"
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 2
done

echo "!! /api/health không trả về OK sau 60 giây"
if [ -n "$PREV_TAG" ]; then
  echo "== Quay về $PREV_TAG"
  TAG="$PREV_TAG" docker compose up -d app worker
fi
exit 1
