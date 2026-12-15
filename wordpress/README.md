# Bản thử WordPress (chỉ để so sánh)

Plugin `tvn-flights` dựng luồng vé máy bay tối thiểu trên WooCommerce, chạy ở https://wpthu.liberahub.com
(gói Plesk riêng, không đụng vivagotravel.com hay ticket.vivagotravel.com). Dữ liệu mẫu chép giản lược từ
`src/lib/tripota/mock.ts`. Không dùng cho production.

Cài: WordPress 7.2 + WooCommerce, chép thư mục `tvn-flights` vào `wp-content/plugins`, kích hoạt.
Cần cron thật mỗi phút: `wp cron event run --due-now && wp action-scheduler run` (đã đặt ở /etc/cron.d/wpthu-liberahub).
