# Bản thử WordPress (chỉ để so sánh)

Plugin `tvn-flights` dựng luồng vé máy bay tối thiểu trên WooCommerce, chạy ở https://wpthu.liberahub.com
(gói Plesk riêng, không đụng vivagotravel.com hay ticket.vivagotravel.com). Dữ liệu mẫu chép giản lược từ
`src/lib/tripota/mock.ts`. Không dùng cho production.

Cài: WordPress 7.2 + WooCommerce, chép thư mục `tvn-flights` vào `wp-content/plugins`, kích hoạt.
Cần cron thật mỗi phút: `wp cron event run --due-now && wp action-scheduler run` (đã đặt ở /etc/cron.d/wpthu-liberahub).

## Bản đồ khám phá `[tvn_map]`

- Dựng từ engine và style của plugin Wayfold (MapLibre GL JS 5.14.0 + `assets/travel-style.json`, nền OpenFreeMap), đổi màu theo bảng slate/navy của bản demo GitHub.
- MapLibre không đưa vào repo. Hãy tải về `tvn-flights/vendor/maplibre/` từ jsdelivr (`maplibre-gl@5.14.0/dist/maplibre-gl.js` và `.css`) rồi kiểm tra md5: js `4653c5eade2b09cd0aee486ad723c899`, css `adcad9c90935768eae35fad8fdf982bf`.
- Sau khi giải nén tar trên server, nhớ chmod 644 cho file và 755 cho thư mục, nếu không nginx sẽ trả 403.
