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
pnpm admin:create ban@vidu.vn owner   # tạo tài khoản quản trị, mật khẩu hỏi trên terminal
```

Không có `TRIPOTA_*` (hoặc `TRIPOTA_MODE=mock`) thì tìm chuyến dùng dữ liệu mẫu; trang kết quả ghi rõ "dữ liệu mẫu".

Kiểm tra trước khi mở pull request: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

Test tích hợp luồng tiền với PostgreSQL thật (CI chạy tự động với service postgres):

```bash
createdb -h localhost -U tvn tvn_test
export TEST_DATABASE_URL=postgresql://tvn:tvn@localhost:5432/tvn_test
DATABASE_URL=$TEST_DATABASE_URL pnpm db:deploy
pnpm test:db     # xóa trắng mọi bảng của tvn_test trước mỗi test; từ chối DB không có chữ "test"
```

Kiểm thử trình duyệt (Playwright) trên bản build thật với dữ liệu mẫu Tripota, CI chạy sau bước build:

```bash
createdb -h localhost -U tvn tvn_e2e
pnpm exec playwright install chromium   # lần đầu
pnpm build
E2E_DATABASE_URL=postgresql://tvn:tvn@localhost:5432/tvn_e2e pnpm e2e
```

`e2e/serve.mjs` xóa trắng DB e2e (migrate, bật công tắc tìm/giữ chỗ, tạo một tài khoản chủ chỉ dùng cho kiểm thử) rồi chạy `.next/standalone/server.js` ở cổng 3200. Bộ test gồm luồng đặt vé đầy đủ (tìm bằng ô gợi ý → lọc → chọn → nhập khách → giữ chỗ → thanh toán thử → tra cứu đơn → quản trị thấy đơn), link tìm kiếm chia sẻ, và kiểm tra nhanh các trang công khai trên máy tính và điện thoại (mở được, không tràn ngang, 404, noindex, header bảo mật, quản trị bắt đăng nhập). Lỗi trên CI thì tải báo cáo `playwright-report` trong mục Artifacts của lần chạy.

## Quy tắc an toàn với Tripota

- Không bao giờ gọi `book` với `autoIssue=true`. Chỉ `issueticket` mới trừ tiền, và chỉ gọi sau khi thanh toán đã được xác nhận qua IPN, khi công tắc `tripota.issue` đang bật.
- Mỗi lệnh gọi Tripota ghi một dòng `TripotaCallLog`; không ghi khóa hay token.
- Khóa Tripota chỉ nằm trong `.env` trên server, không bao giờ vào repo.

## Tìm chuyến và trang quản trị

- `/ve-may-bay`: khách tìm chuyến một chiều hoặc khứ hồi. API `POST /api/flights/search` trả 503 khi công tắc `flight.search` tắt, giới hạn 20 lần/phút mỗi IP, nhớ kết quả 5 phút, tìm song song các hệ trong `TRIPOTA_SYSTEMS` (mặc định `VJ,1A`), bỏ chặng hết chỗ và không bao giờ trả `flightValue` cho trình duyệt.
- `/quan-tri`: đăng nhập email + mật khẩu (scrypt, phiên 7 ngày trong cookie httpOnly, DB chỉ lưu SHA-256 của token, 5 lần thử/phút mỗi IP). Bật/tắt công tắc, xem 20 lệnh gọi Tripota gần nhất. `tripota.issue` và `payment.live` chỉ tài khoản `owner` đổi được.

## Phí dịch vụ

Giá khách thấy = giá nhập Tripota + phí dịch vụ theo bảng `ServiceFeeRule` (chủ sửa ở `/quan-tri/phi-dich-vu`). Mức tính cho mỗi khách mỗi chiều; chọn chính sách khớp cụ thể nhất (hãng, rồi nội địa/quốc tế, rồi ưu tiên). Lựa chọn chuyến lưu giá nhập và phí riêng (`StoredOffer.fee`); đơn lưu `netAmount`, `serviceFee`, `totalAmount` và bản chụp chính sách (`feeRule`). Không có chính sách nào thì phí 0, bán đúng giá nhập. Hóa đơn ở chế độ "chỉ phí dịch vụ" ghi đúng `serviceFee` của đơn.

## Giữ chỗ (giai đoạn 2)

Luồng khách: tìm chuyến → **Chọn** → `/ve-may-bay/dat-cho` (Tripota `select` kiểm lại giá, nhập người liên hệ và hành khách) → **Giữ chỗ** (`book` với `autoIssue=false`, không trừ tiền) → trang đơn `/ve-may-bay/don/<mã>?t=<mã truy cập>`.

- `flightValue` chỉ nằm trong bộ nhớ server 20 phút, trình duyệt chỉ nhận id ngẫu nhiên.
- Đơn được ghi vào bảng `FlightOrder` trước khi gọi Tripota. Trạng thái: `HOLD_PENDING`, `HELD`, `HOLD_FAILED`, `CANCELLED`, `EXPIRED`.
- Giữ chỗ cần cả hai công tắc `flight.search` và `tripota.book`; mỗi IP tối đa 5 lần giữ chỗ / 10 phút. Đơn đặt khi đang đăng nhập quản trị được đánh dấu **nội bộ**.
- Tên hành khách tự bỏ dấu, viết hoa. Kiểm tra số khách, độ tuổi tại ngày bay, hộ chiếu cho chuyến quốc tế.
- Worker chạy `expire-holds` mỗi 5 phút: hủy (`cancelbooking`) chỗ giữ chưa thanh toán khi còn 15 phút tới hạn.
- `/quan-tri/don-hang`: danh sách đơn, **Kiểm tra** (`retrieve`) và **Hủy chỗ** (`cancelbooking`).

## Thanh toán và xuất vé (giai đoạn 3)

Trang đơn hiện nút thanh toán cho đơn đang giữ chỗ (còn hơn 20 phút). Link thanh toán sống tối đa 15 phút.

| Cổng | Biến `.env` | Địa chỉ khai báo với cổng |
| --- | --- | --- |
| VNPay | `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_PAY_URL` (mặc định sandbox) | IPN: `https://<tên miền>/api/payments/vnpay/ipn` |
| payOS | `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` | Webhook: `https://<tên miền>/api/payments/payos/webhook` |

- Tiền chỉ được ghi nhận từ IPN (VNPay) hoặc webhook (payOS) đã kiểm chữ ký, đúng số tiền. Trang trả về chỉ hiển thị.
- Công tắc `payment.live` tắt: chỉ **đơn nội bộ** (đặt khi đang đăng nhập quản trị) thấy nút thanh toán, để thử sandbox hoặc số tiền nhỏ. Bật thì mọi khách thanh toán được.
- Tiền về khi chỗ đã hủy/hết hạn: đơn chuyển `REFUND_NEEDED`.
- Quản trị (chủ): **Đã nhận CK** để xác nhận chuyển khoản tay kèm mã giao dịch.
- Worker `issue-tickets` mỗi phút xuất vé (`issueticket`) cho đơn `PAID` khi công tắc `tripota.issue` bật và trong **hạn mức** (số đơn/ngày, giá trị tối đa/đơn; chỉnh ở `/quan-tri`). Vượt hạn mức: chủ bấm **Duyệt xuất vé**.
- Lỗi mạng khi xuất vé: đơn `ISSUE_UNKNOWN`, không tự thử lại; bấm **Kiểm tra** (`retrieve`): `TICKETED` → đã xuất, `OK` → xuất lại.

### Biến môi trường Tripota (thêm vào `/opt/ticketvietnam/.env` trên server)

| Biến | Giá trị |
| --- | --- |
| `TRIPOTA_BASE_URL` | `https://prod-apihub.tripota.com.vn` |
| `TRIPOTA_PARTNER_CODE`, `TRIPOTA_USERNAME`, `TRIPOTA_PASSWORD` | Tripota cấp |
| `TRIPOTA_SYSTEMS` | `VJ,1A` (thêm `TH`, `AK` khi được mở) |
| `TRIPOTA_AGENCY_NAME`, `TRIPOTA_AGENCY_EMAIL`, `TRIPOTA_AGENCY_PHONE` | Liên hệ đại lý gửi kèm khi giữ chỗ (không bắt buộc) |

Sau khi sửa `.env`: `cd /opt/ticketvietnam && TAG=$(cat .current_tag) docker compose up -d app`.

### Tạo tài khoản quản trị trên server

```bash
cd /opt/ticketvietnam
TAG=$(cat .current_tag) docker compose --profile migrate run --rm -it migrate \
  node_modules/.bin/tsx src/scripts/create-admin.ts ban@vidu.vn owner
```

Mật khẩu (ít nhất 12 ký tự) được hỏi hai lần và không hiện trên màn hình. Chạy lại cùng email để đổi mật khẩu; mọi phiên cũ bị đăng xuất.

Lệnh này chỉ cần cho tài khoản chủ đầu tiên, hoặc để khôi phục khi mất quyền (nó mở khóa và bỏ cờ mật khẩu tạm). Các tài khoản khác do chủ quản lý trên web:

- `/quan-tri/tai-khoan` (chỉ chủ): thêm tài khoản với mật khẩu tạm hiện một lần, đổi quyền Chủ/Quản trị, khóa/mở khóa (khóa là thoát mọi phiên), cấp lại mật khẩu tạm. Luôn phải còn ít nhất một chủ đang hoạt động; không tự khóa hay tự hạ quyền.
- `/quan-tri/doi-mat-khau`: ai cũng tự đổi được. Tài khoản đang dùng mật khẩu tạm bị chuyển tới đây cho đến khi đổi.
- `/quan-tri/nhat-ky`: nhật ký thao tác (bảng `AuditLog`): đăng nhập/đăng nhập sai, công tắc, hạn mức, hủy chỗ, xác nhận chuyển khoản, duyệt/xuất lại vé, báo phí/hoàn tiền, hóa đơn, tài khoản. Lọc theo thao tác, người làm, đối tượng.

## Email cho khách

Mỗi bước của đơn xếp một email vào hộp thư đi (bảng `EmailOutbox`, mỗi đơn mỗi loại một email): giữ chỗ (kèm link thanh toán), đã nhận thanh toán, vé điện tử (số vé), chờ hoàn tiền. Worker `send-emails` gửi mỗi phút qua Resend, lỗi thì thử lại tối đa 5 lần.

- Cần `RESEND_API_KEY`, `EMAIL_FROM` (ví dụ `ticketvietnam <ve@ticket.vivagotravel.com>`, tên miền đã xác minh trên Resend), tùy chọn `EMAIL_REPLY_TO`. Thiếu khóa thì email chỉ ghi log với trạng thái "chỉ ghi log".
- `/quan-tri/don-hang` có cột Email; chủ doanh nghiệp bấm "gửi lại" để gửi lại một email.

## Đối soát và cảnh báo

- `/quan-tri/doi-soat`: đơn cần xử lý (cần hoàn tiền, xuất vé chưa rõ hoặc thất bại, đang xuất quá 10 phút, đã trả tiền quá 30 phút chưa xuất, lệch tiền, trả tiền nhiều lần), tổng tiền theo cổng trong một ngày (giờ VN), bảng giao dịch và nút tải CSV để so với sao kê VNPay/payOS.
- Worker `check-alerts` chạy mỗi 5 phút, báo Telegram mỗi (đơn, loại) một lần (bảng `Alert`). Cổng báo sai số tiền cũng tạo cảnh báo.
- Cần `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`; thiếu thì chỉ ghi log.

## Dữ liệu mẫu (khi chưa có Tripota, cổng thanh toán, Resend, Telegram)

Đặt `TRIPOTA_MODE=mock` trong `.env` (server: `/opt/ticketvietnam/.env`, giữ nguyên các khóa `TRIPOTA_*`), khởi động lại `app` và `worker`. Bỏ dòng này khi Tripota đã whitelist IP. Trang `/quan-tri/du-lieu-mau` tóm tắt mọi thứ dưới đây.

- **Tìm chuyến mẫu**: nhiều hãng (VJ trên hệ VJ; VN, QH, VU trên hệ 1A), giờ bay rải trong ngày, giá theo quãng đường, ngày cuối tuần và ngày gần, hạng rẻ không hoàn và không ký gửi, chuyến ít chỗ, chuyến hết chỗ (bị lọc). Quốc tế (SGN–ICN, HAN–BKK...) có chuyến nối và cần hộ chiếu. Cùng chặng, cùng ngày luôn ra cùng kết quả. Lựa chọn thứ hai của mỗi hệ đổi giá khi kiểm tra lại.
- **Tình huống lỗi**: email người liên hệ chứa `giucho-loi` (giữ chỗ lỗi), `hethan-som` (giữ chỗ 40 phút), `xuatve-loi` (xuất vé lỗi), `xuatve-chuaro` (xuất vé không rõ, bấm Kiểm tra sẽ thấy đã xuất). Ví dụ `an+xuatve-loi@vidu.vn`.
- **Cổng thanh toán thử** `/ve-may-bay/thanh-toan-thu`: chọn thành công, thất bại hoặc khách hủy. Chỉ đơn dữ liệu mẫu dùng được; cổng thật (VNPay, payOS) chỉ hiện với đơn mẫu khi là đơn nội bộ và công tắc `payment.live` tắt, nên khách không bao giờ trả tiền thật cho chỗ không có thật.
- **Xuất vé mẫu**: đơn mẫu tự xuất vé mẫu sau khi thanh toán, không cần công tắc `tripota.issue` và không tính vào hạn mức.
- **Hộp thư** `/quan-tri/hop-thu`: xem nội dung mọi email và cảnh báo Telegram hệ thống đã tạo, kể cả khi chưa có Resend/Telegram.
- **12 đơn mẫu đủ trạng thái** (mã `TVNMAU01`–`TVNMAU12`, đơn nội bộ, email ở `example.com` không bao giờ được gửi, worker không đụng tới):

  ```bash
  pnpm seed:demo            # máy lập trình viên; thêm --xoa để chỉ xóa
  # server
  cd /opt/ticketvietnam
  TAG=$(cat .current_tag) docker compose --profile migrate run --rm migrate \
    node_modules/.bin/tsx src/scripts/seed-demo.ts
  ```

  Lệnh in đường link trang đơn của từng trạng thái. Ở `/quan-tri/don-hang` mỗi đơn có link "xem như khách".
- **Du thuyền và tham quan**: dữ liệu mẫu ở `src/lib/catalog/sample.ts` (tên giả, giá minh họa), xem trước tại `/quan-tri/du-lieu-mau`, chưa hiện cho khách.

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
5. Sao lưu ngoài server (Cloudflare R2): tạo bucket (vd `ticketvietnam-backups`, bật lifecycle xóa sau 90 ngày) và một R2 API token quyền *Object Read & Write* cho bucket đó, rồi thêm `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` vào `/opt/ticketvietnam/.env`. Từ lần sao lưu sau, `backup.sh` tự đẩy lên R2; lỗi sao lưu hoặc lỗi đẩy được báo Telegram.
6. Diễn tập khôi phục mỗi tháng: `/opt/ticketvietnam/restore-check.sh` nạp bản sao lưu mới nhất vào PostgreSQL tạm và in số đơn, số thanh toán (không đụng dữ liệu đang chạy).
7. Lưu ý: mỗi lần bấm *Apply* trong tường lửa Plesk, quy tắc mạng của Docker bị xóa. Sau đó phải khởi động lại Docker (Tools & Settings → Services).

### Giám sát

- **UptimeRobot** (gói miễn phí, 5 phút/lần): monitor HTTP(s) tới `https://ticket.vivagotravel.com/api/health?worker=1`. Trả 503 khi cơ sở dữ liệu không kết nối được hoặc worker không có nhịp tim quá 15 phút. Gắn cảnh báo về email và Telegram.
- **Lỗi máy chủ**: `src/instrumentation.ts` ghi mọi lỗi render/route/server action vào hàng cảnh báo (mỗi tuyến + mã lỗi một lần mỗi giờ, đã che email/token). Worker gửi qua Telegram cùng cảnh báo đơn bất thường, nên không cần Sentry ở giai đoạn này.

### Bật triển khai tự động (đã bật từ 14/12/2026)

Trong GitHub → Settings → Secrets and variables → Actions:

| Loại | Tên | Giá trị |
| --- | --- | --- |
| Secret | `DEPLOY_HOST` | `178.128.57.164` |
| Secret | `DEPLOY_USER` | `deploy` |
| Secret | `DEPLOY_SSH_KEY` | khóa riêng SSH của user `deploy` |
| Secret | `DEPLOY_KNOWN_HOSTS` | kết quả `ssh-keyscan 178.128.57.164` |
| Variable | `DEPLOY_ENABLED` | `true` |

## Sau bán: tra cứu đơn, đổi/hoàn vé, hoàn tiền

- `/tra-cuu-don`: khách nhập mã đơn + email để mở lại trang đơn (giới hạn 5 lần/10 phút mỗi IP, sai gì cũng cùng một thông báo).
- Trang đơn: khách tự hủy chỗ đang giữ; đơn đã xuất vé gửi yêu cầu hoàn vé, đổi chuyến, sửa thông tin hoặc yêu cầu khác; đồng ý/hủy báo phí (hiệu lực 24 giờ).
- `/quan-tri/yeu-cau`: nhân viên báo phí (hoàn: hãng hoàn − phí hãng − phí DV; đổi: chênh lệch + phí hãng + phí DV), từ chối có lý do, hoàn tất đổi/sửa; chủ ghi nhận hoàn tiền (không vượt tổng đã thu, khóa dòng đơn khi ghi), thử xuất lại hoặc chuyển đơn xuất vé lỗi sang hoàn tiền.
- Bước làm với hãng (hoàn/đổi trên Tripota hoặc cổng hãng) vẫn làm tay; hệ thống giữ trạng thái, số tiền, email cho khách và cảnh báo Telegram.

## Hóa đơn điện tử (NĐ 254/2026)

- Mỗi đơn một bản ghi `EInvoice`. Khách nhập thông tin công ty/cá nhân trên trang đơn tới khi hóa đơn được lập; không nhập thì ghi "Bán cho người tiêu dùng" (hóa đơn thiếu thông tin người mua không dùng được để hạch toán chi phí).
- Worker `issue-invoices` (5 phút/lần) lập hóa đơn cho đơn đã xuất vé quá thời gian chờ (mặc định 60 phút). Đơn mẫu lập bằng bản thử (số `THU-...`); đơn thật cần công tắc `invoice.issue` + `INVOICE_PROVIDER`.
- `/quan-tri/hoa-don`: kế toán chọn ghi doanh thu "chỉ phí dịch vụ" (mặc định, phí 0 = không lập) hay "toàn bộ tiền vé", thuế suất, thời gian chờ. Đơn hoàn tiền sau khi lập được đánh dấu cần lập hóa đơn điều chỉnh.
- Chưa có adapter nhà cung cấp thật (MISA meInvoice, Viettel S-Invoice, VNPT, EasyInvoice...): thêm một `InvoiceProvider` trong `src/lib/invoice/provider.ts` khi đã chọn.

## Tên miền tạm và trang pháp lý

- Mặc định mọi trang gửi `X-Robots-Tag: noindex` (qua `src/proxy.ts`) và `robots.txt` chặn toàn bộ. Chỉ đặt `SITE_INDEXABLE=true` trên tên miền chính thức; khi đó các trang riêng tư (`/quan-tri`, `/api`, trang đơn) vẫn noindex.
- Trang pháp lý: `/dieu-khoan-su-dung`, `/chinh-sach-bao-mat`, `/chinh-sach-doi-hoan-ve`, `/chinh-sach-thanh-toan`, `/giai-quyet-khieu-nai`, `/thong-tin-doanh-nghiep`, liên kết ở chân mọi trang. Nội dung là bản nháp, cần luật sư rà soát trước khi chạy thật.
- Thông tin doanh nghiệp (tên, MST, địa chỉ, hotline, link thông báo Bộ Công Thương) do chủ sửa ở `/quan-tri/doanh-nghiep`; trường trống hiện "Đang cập nhật".
