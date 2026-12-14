# ticketvietnam

Bán vé máy bay (qua Tripota Flight Hub), du thuyền và vé tham quan. Mỗi phân hệ độc lập tại `/ve-may-bay`, `/du-thuyen`, `/tham-quan`, cuối trang có dải liên kết nhỏ sang phân hệ khác.

Hệ thống chạy thật ngay từ đầu trên `ticket.vivagotravel.com` (server Plesk), sau đó chuyển sang `ticketvietnam.vn`. Không có môi trường dev hay staging trên server: tính năng mới lên server ở trạng thái tắt và được bật bằng công tắc trong bảng `FeatureFlag` (xem `src/lib/flags.ts`).

## Thành phần

| Thành phần | Công nghệ | Ghi chú |
| --- | --- | --- |
| Web khách, quản trị, API | Next.js 16 (App Router, `output: standalone`) | Image `ticket-app` |
| Cơ sở dữ liệu | PostgreSQL 17 + Prisma 7 (`@prisma/adapter-pg`) | Container `db` trên server |
| Việc chạy nền | pg-boss 12 (`src/worker`) | Image `ticket-tools`, dùng chung để chạy migrate |
| CI/CD | GitHub Actions + GitHub Container Registry | `.github/workflows/ci.yml` |

## Chạy trên máy lập trình viên

```bash
cp .env.example .env
docker compose up -d          # PostgreSQL cục bộ
pnpm install
pnpm db:migrate               # tạo bảng
pnpm dev                      # http://localhost:3000
pnpm worker                   # worker, ở cửa sổ khác
```

Kiểm tra trước khi mở pull request: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

## Quy tắc an toàn với Tripota

- Không bao giờ gọi `book` với `autoIssue=true`. Chỉ `issueticket` mới trừ tiền, và chỉ gọi sau khi thanh toán đã được xác nhận qua IPN, khi công tắc `tripota.issue` đang bật.
- Mỗi lệnh gọi Tripota ghi một dòng `TripotaCallLog`; không ghi khóa hay token.
- Khóa Tripota chỉ nằm trong `.env` trên server, không bao giờ vào repo.

## Triển khai

Mỗi lần gộp vào `main`: kiểm tra → build hai image gắn nhãn mã commit → (khi đã bật) SSH vào server chạy `deploy/deploy.sh`, script này sao lưu cơ sở dữ liệu, migrate, chạy bản mới, kiểm tra `/api/health` và tự quay về bản trước nếu lỗi.

### Chuẩn bị server một lần

1. Tạo thư mục `/opt/ticketvietnam`, chép `deploy/.env.example` thành `/opt/ticketvietnam/.env`, đặt mật khẩu ngẫu nhiên, `chmod 600 .env`.
2. Tạo user `deploy` thuộc nhóm `docker`, chủ sở hữu `/opt/ticketvietnam`, đăng nhập bằng khóa SSH riêng cho GitHub Actions.
3. Trong Plesk, mục **Apache & nginx Settings** của `ticket.vivagotravel.com`: tắt proxy mode, thêm vào *Additional nginx directives*:

   ```nginx
   location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_http_version 1.1;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
   }
   ```

4. **Scheduled Tasks** của Plesk: chạy `/opt/ticketvietnam/backup.sh` lúc 02:00 hằng ngày.
5. Lưu ý: mỗi lần bấm *Apply* trong tường lửa Plesk, quy tắc mạng của Docker bị xóa. Sau đó phải khởi động lại Docker (Tools & Settings → Services).

### Bật triển khai tự động (đã bật từ 14/12/2026)

Trong GitHub → Settings → Secrets and variables → Actions:

| Loại | Tên | Giá trị |
| --- | --- | --- |
| Secret | `DEPLOY_HOST` | `178.128.57.164` |
| Secret | `DEPLOY_USER` | `deploy` |
| Secret | `DEPLOY_SSH_KEY` | khóa riêng SSH của user `deploy` |
| Secret | `DEPLOY_KNOWN_HOSTS` | kết quả `ssh-keyscan 178.128.57.164` |
| Variable | `DEPLOY_ENABLED` | `true` |
