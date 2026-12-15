# TicketVietnam – Hệ thống thiết kế (TVN-WP-UI 2.0, plugin 0.6.1)

Toàn bộ giao diện khách nằm trong plugin `tvn-flights` (`assets/tvn.css`). Không sửa lõi WordPress, Kadence hoặc WooCommerce, không dùng `zoom` hay `scale` để thu nhỏ. Lớp "UI 2.0" nằm ở cuối `tvn.css` và ghi đè lớp cũ bằng token.

## 1. Màu (chốt 15/12/2026 22:32, bảng sáng 0.6.1)

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--tvn-primary` | `#234B7D` | Thương hiệu, menu đang chọn, ngày đang chọn, viền nút phụ, viền focus (8,85:1 trên trắng) |
| `--tvn-primary-hover` | `#1B3C66` | Di chuột trên phần tử navy |
| `--tvn-cta` | `#D6561F` | Nút hành động chính. Chữ trắng 4,03:1, chữ nút đậm 19px |
| `--tvn-cta-hover` | `#B5410F` | Di chuột trên nút chính (5,63:1) |
| `--tvn-price` | `#D6561F` | Chữ giá (đậm, cỡ lớn) |
| `--tvn-accent` | `#4BA596` | Chữ "vietnam" trong logo, biểu tượng (không dùng cho chữ thường) |
| `--tvn-accent-text` | `#34786D` | Chữ màu xanh ngọc (5,18:1) |
| `--tvn-success` | `#2A7858` | Trạng thái tốt |
| `--tvn-warn` | `#B45309` | Trạng thái chờ, cảnh báo |
| `--tvn-error` | `#D93025` | Lỗi nhập |
| `--tvn-ink` | `#111729` | Chữ chính |
| `--tvn-label` | `#48556A` | Nhãn ô nhập, nhãn bộ lọc |
| `--tvn-muted` | `#65738C` | Chữ phụ (4,58:1 trên `#F8FAFC`) |
| `--tvn-subtle` | `#F8FAFC` | Nền trang, nền cột giá |
| `--tvn-tint` | `#EAF0F7` | Nền chọn, nhãn thông tin |
| `--tvn-chip` | `#E9EDF2` | Nền nhãn nhỏ |
| `--tvn-line` | `#E3E8EF` | Viền thẻ, đường kẻ |

Dải đầu trang chủ dùng nền sáng (`#E8EFF8` → `#F8FAFC`), chữ tiêu đề `#111729`; không còn nền navy đậm. Màu cam chỉ cho nút chính và giá.
Lịch sử: 0.6.0 dùng navy `#163A6B`, cam `#C2410C`, xanh ngọc `#0F766E` (bị đánh giá tối). Cam `#ED7445` trong ảnh mẫu không dùng vì chữ trắng chỉ đạt 2,92:1.

## 2. Chữ

Phông Be Vietnam Pro, dự phòng phông hệ thống.

| Token | Điện thoại | Máy tính (≥1024px) |
|---|---|---|
| `--tvn-fs-hero` | 26px | 32px |
| `--tvn-fs-page` | 24px | 28px |
| `--tvn-fs-sec` | 20px | 22px |
| `--tvn-fs-dense` (bảng, thẻ chuyến, bộ lọc) | 16px | 14px |
| `--tvn-fs-sm` | 13px | 13px |
| `--tvn-fs-cap` (nhãn nhỏ) | 12px | 12px |

Quy tắc: chữ 14px chỉ ở vùng dày thông tin trên máy tính. Trên điện thoại chữ thân và mọi ô nhập tối thiểu 16px để iPhone không tự phóng to.

## 3. Kích thước, khoảng cách, bo góc

| Token | Giá trị |
|---|---|
| `--tvn-wrap` | 1280px (khung nội dung) |
| `--tvn-h-hd` | 56px (đầu trang) |
| `--tvn-h-search` | 56px (ô trong khung tìm) |
| `--tvn-h-input` | 44px điện thoại / 40px máy tính (ô biểu mẫu) |
| `--tvn-h-btn` | 44px (nút chính) |
| `--tvn-radius-sm` / `--tvn-radius` / `--tvn-radius-lg` | 6 / 8 / 10px |
| `--tvn-sp-1…7` | 4, 8, 12, 16, 24, 32, 40px |
| `--tvn-sec-gap` | 32px điện thoại / 40px máy tính |

Vùng chạm trên điện thoại (<1024px) tối thiểu 44px cho nút Chọn, sắp xếp, bộ lọc, tra cứu.

## 4. Thành phần

- **Dải bản chạy thử** `.tvn-demo`: hiện khi chế độ kết nối hãng chưa phải "live". Nội dung: "Bản chạy thử. Giá và chuyến bay là dữ liệu mẫu, chưa nhận thanh toán thật."
- **Đầu trang** `.tvn-hd`: nền trắng 56px, logo chữ, menu (Vé máy bay, Hỗ trợ), hotline 0865577177, nút viền "Tra cứu đặt chỗ". Điện thoại: biểu tượng gọi + menu.
- **Khung tìm** `.tvn-sx`: một chiều/khứ hồi, Từ/Đến có nút đảo, Ngày đi/Ngày về, Hành khách, nút "Tìm chuyến bay". Máy tính: 1 hàng; 768–1023px: 2 cột; <768px: 1 cột; <360px: hai ô ngày xếp dọc.
- **Thanh tóm tắt** `.tvn-sum`: chặng, ngày, số khách, nút "Sửa" mở lại khung tìm.
- **Các bước đặt vé** `.tvn-steps`: 5 bước; điện thoại chỉ hiện tên bước hiện tại.
- **Dải ngày** `.tvn-days`: ±3 ngày với giá thấp nhất.
- **Cột lọc** `.tvn-filt`: Điểm dừng, Giờ cất cánh, Hành lý, Hãng; dính bên trái ở máy tính, nút "Bộ lọc" thu gọn ở điện thoại.
- **Sắp xếp** `[data-sorts]`: Rẻ nhất / Bay sớm nhất / Nhanh nhất.
- **Thẻ chuyến** `.tvn-fc`: hãng, giờ, thời gian bay, điểm dừng, nhãn hành lý/đổi hoàn/chỗ còn, cột giá + "Chọn". "Chi tiết chuyến bay và điều kiện vé" mở bảng hành trình, hạng vé, hành lý, đổi hoàn và bảng giá (giá vé hãng, phí dịch vụ, tổng).
- **Khung chờ** `.tvn-skel`: 3 thẻ xám nhấp nháy khi đang tìm (tắt hiệu ứng khi người dùng chọn giảm chuyển động).
- **Thông báo** `.tvn-err` (role=alert, có "Thử lại"), `.tvn-okmsg`, trạng thái trống (role=status).
- **Nhãn trạng thái đơn** `.tvn-st` 5 tông: info, ok, warn, bad, muted. Bảng ánh xạ trong `tvn_status_view()`: Chờ thanh toán, Hết hạn giữ chỗ, Đã thanh toán đang xuất vé, Đang xử lý, Đã xuất vé, Đang xử lý hoàn vé, Đã hoàn, Thanh toán lỗi, Đã hủy.
- **Tra cứu đặt chỗ** `.tvn-lk`: mã đặt chỗ + email, thẻ kết quả (trạng thái, thanh toán, vé, tổng tiền, hạn thanh toán, chặng, hành khách, hành động), gửi yêu cầu đổi/hoàn, khối hỗ trợ có hotline.
- **404**: tiêu đề "Không tìm thấy trang", khung tìm và liên kết về trang chủ.

## 5. Khả năng tiếp cận (WCAG 2.2 AA)

- Viền focus 3px `--tvn-primary`, cách 2px, cho mọi liên kết, nút, ô nhập (thắng kiểu mặc định của theme). Trên nền hero tối dùng viền trắng.
- Liên kết "Bỏ qua điều hướng" tới `#main`.
- `aria-current` ở menu, `aria-label` cho nút Chọn (gồm hãng, giờ, giá) và số điện thoại.
- Tôn trọng `prefers-reduced-motion`.
- Các cặp màu chữ/nền ở mục 1 đều ≥4,5:1.

## 6. Nội dung

- Không hiện nhãn kỹ thuật (GDS, autoIssue, tên nhà cung cấp, ISO, UTC).
- Không ghi "giá trọn gói", "đã gồm thuế phí", "xuất vé tức thì".
- Thông tin doanh nghiệp chưa có thì ghi "Đang cập nhật", không tự điền.
- Tên tạm "TicketVietnam", hotline 0865577177 (chủ dự án cung cấp 15/12/2026).
