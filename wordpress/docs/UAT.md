# Danh sách nghiệm thu (UAT) – TVN-WP-UI 2.0, plugin 0.6.0

Môi trường thử: https://wpthu.liberahub.com (staging). Bản chính: https://ticket.vivagotravel.com.
Ký hiệu: [x] đã kiểm 15/12/2026, [ ] người nghiệm thu kiểm lại.

## A. Nền thiết kế
- [x] Màu đúng bộ đã chốt: navy #163A6B, nút cam #C2410C, xanh ngọc #0F766E.
- [x] Chữ máy tính 14px ở thẻ chuyến/bộ lọc; điện thoại ≥16px; ô nhập ≥16px.
- [x] Không dùng zoom/scale; không sửa lõi WP, Kadence, WooCommerce.
- [x] Dải "Bản chạy thử" hiện ở mọi trang khi dùng dữ liệu mẫu.
- [ ] Tab bằng bàn phím từ đầu trang: liên kết "Bỏ qua điều hướng" hiện trước tiên.

## B. Trang chủ và tìm kiếm
- [x] Đầu trang 56px, hotline 0865577177 bấm gọi được, nút "Tra cứu đặt chỗ".
- [x] 1366×768: thấy trọn khung tìm và hàng đầu "Giá vé chặng phổ biến".
- [x] 390/360/320px: khung tìm 1 cột, nút "Tìm chuyến bay" đủ rộng, không cuộn ngang.
- [ ] Đổi Một chiều/Khứ hồi, đảo Từ/Đến, chọn ngày, chọn số khách hoạt động bằng chuột và bàn phím.

## C. Kết quả và đặt vé
- [x] 1440×900: thấy ít nhất 3 chuyến.
- [x] Lọc theo điểm dừng, giờ, hành lý, hãng; sắp xếp 3 kiểu; đếm bộ lọc đang bật.
- [x] "Chi tiết chuyến bay và điều kiện vé" hiện hành trình, hạng vé, hành lý, đổi hoàn, bảng giá.
- [x] Khung chờ hiện khi bấm tìm.
- [ ] Đi hết 5 bước đặt vé với dữ liệu mẫu, giữ chỗ thành công, nhận mã đặt chỗ.
- [ ] Điện thoại: nút "Bộ lọc" mở/đóng, bấm "Chọn" thuận tay.

## D. Giao dịch và nội dung
- [x] Tra cứu bằng mã đặt chỗ + email hiện thẻ đơn với nhãn trạng thái đúng.
- [x] 404 tiếng Việt, có khung tìm.
- [ ] Hủy giữ chỗ từ trang tra cứu, gửi yêu cầu đổi/hoàn.
- [ ] Email xác nhận và mặt vé hiển thị đúng tên tạm và hotline.

## E. Chất lượng
- [x] Tiêu đề, mô tả, Open Graph, JSON-LD trang chủ và trang chặng.
- [x] noindex: đặt vé, tra cứu, giỏ hàng, thanh toán, tài khoản, trang kết quả có tham số.
- [x] Tương phản chữ/nền ≥4,5:1 cho các cặp màu chính.
- [x] Viền focus 3px rõ trên nút, liên kết, ô nhập.
- [ ] PageSpeed di động trang chủ: điểm ≥90, LCP ≤2,5 s, CLS ≤0,1.
- [x] Kiểm thử tự động `wp eval-file .../tests/tvn-test.php`: 46/46.

## F. Nghiệm thu cuối
- [ ] Chủ dự án duyệt giao diện trên điện thoại thật và máy tính.
- [x] Đưa bản 0.6.0 lên ticket.vivagotravel.com và chạy lại kiểm thử tự động (46/46, 15/12/2026 22:08).

## Ngoài phạm vi nghiệm thu giao diện (phụ thuộc bên ngoài)
Các mục sau không chặn nghiệm thu UI 2.0; sẽ bổ sung khi có:
- Thông tin doanh nghiệp, mã số thuế, địa chỉ, giấy phép (hiện "Đang cập nhật").
- Nội dung chính sách chính thức (điều khoản, bảo mật, đổi hoàn, thanh toán, khiếu nại) sau khi luật sư rà soát.
- Logo chính thức (hiện là logo chữ tạm).
- Ảnh điểm đến (`uploads/tvn-dest-<mã>.jpg`).
- Lịch giá và điều kiện vé chi tiết từ API hãng: chờ nhà cung cấp mở kết nối cho máy chủ (IP chưa được cho phép).
- Khóa cổng thanh toán VNPay/payOS, kênh Telegram.
