# Nhật ký thay đổi plugin tvn-flights (TicketVietnam – Vé máy bay)

## 0.6.1 – 15/12/2026
- Bảng màu sáng theo ảnh mẫu do chủ dự án gửi: navy #234B7D, cam #D6561F (hover #B5410F), xanh ngọc #4BA596 cho logo/biểu tượng, chữ #111729/#48556A/#65738C, viền #E3E8EF.
- Trang chủ: dải đầu nền sáng thay nền navy đậm.
- Chữ nút chính 19px đậm. Email và theme-color dùng navy mới.

## 0.6.0 – 15/12/2026 (TVN-WP-UI 2.0)

Chặng A – Nền thiết kế
- Bộ token màu, chữ, kích thước, khoảng cách, bo góc 6–10px, khung 1280px (xem DESIGN_SYSTEM.md). Giữ bộ màu navy + cam + xanh ngọc đã chốt.
- Chữ 14px chỉ ở vùng dày thông tin trên máy tính; điện thoại và ô nhập 16px.
- Viền focus thống nhất, liên kết bỏ qua điều hướng, tôn trọng giảm chuyển động.
- Dải "Bản chạy thử" khi chưa kết nối hãng thật.

Chặng B – Trang chủ và tìm kiếm
- Đầu trang trắng 56px: menu Vé máy bay, Hỗ trợ; hotline 0865577177; nút "Tra cứu đặt chỗ".
- Trang chủ gọn: hero thấp hơn, khung tìm nổi chồng hero, dải tin cậy 4 ý ngay dưới. Ở 1366×768 thấy trọn khung tìm và hàng đầu chặng phổ biến.
- Ô tìm 56px; lưới đúng 1/2/4 cột theo màn hình (sửa lỗi nút Tìm bị cắt trên điện thoại).
- Tiêu đề trang chủ, mô tả, Open Graph, JSON-LD TravelAgency + WebSite.

Chặng C – Kết quả và đặt vé
- Cột lọc dính bên trái (Điểm dừng, Giờ cất cánh, Hành lý, Hãng, đếm bộ lọc đang bật, Xóa lọc); điện thoại thu vào nút "Bộ lọc".
- Nút sắp xếp Rẻ nhất / Bay sớm nhất / Nhanh nhất.
- Thẻ chuyến gọn 131px (máy tính), "Chi tiết chuyến bay và điều kiện vé" cùng hàng nhãn; bảng giá tách giá vé hãng, phí dịch vụ, tổng. Ở 1440×900 thấy 3 chuyến.
- Trang kết quả bỏ dải tiêu đề trang; thanh tóm tắt 2 cột trên điện thoại.
- Khung chờ khi đang tìm; lỗi tìm có nút "Thử lại"; trạng thái trống rõ ràng.
- Sửa số bước hiện tại bị méo trên điện thoại.

Chặng D – Giao dịch và nội dung
- Nhãn trạng thái đơn thống nhất (9 trạng thái, 5 tông màu) dùng ở tra cứu.
- Trang tra cứu đặt chỗ mới: thẻ đơn, chặng, hành khách, hành động thanh toán/hủy/mặt vé, yêu cầu đổi hoàn, khối hỗ trợ.
- Trang 404 tiếng Việt (cả tiêu đề tab).
- Đặt tên tạm TicketVietnam + hotline vào thông tin doanh nghiệp nếu còn trống; các trường khác để "Đang cập nhật".
- Trang WooCommerce đổi tên tiếng Việt; trang mẫu và bài "Hello world!" chuyển nháp; trang chính sách bảo mật của WordPress trỏ về trang tiếng Việt.

Chặng E – Chất lượng
- noindex cho đặt vé, tra cứu, giỏ hàng, thanh toán, tài khoản, cửa hàng và trang kết quả có tham số tìm; loại khỏi sơ đồ trang.
- Vùng chạm 44px trên điện thoại cho nút Chọn, sắp xếp, bộ lọc, tra cứu.
- Kiểm thử tự động: 46 bước (thêm: ánh xạ trạng thái, tên/hotline tạm, cấu trúc trang kết quả).

Không đổi: API, nghiệp vụ, máy trạng thái đặt vé, cổng xuất vé (vẫn tắt), thanh toán thật (vẫn tắt).

## 0.5.6 – 15/12/2026
- Lớp bảo mật: header bảo mật, chặn dò tài khoản, tắt XML-RPC, khóa đăng nhập sai 5 lần/15 phút, giới hạn tìm 30/10 phút và tra cứu 10/15 phút theo IP.
- Trang quay về payOS phải kèm khóa đơn; ẩn lỗi kỹ thuật với khách.
- Kiểm tra sẵn sàng chạy thật (trang quản trị + `wp tvn preflight`).

## 0.5.0 – 0.5.5 – 15/12/2026
- 5 đợt giao diện: màu navy + cam, trang chủ 7 khối `[tvn_home]`, trang kết quả mới, 40 trang chặng `/ve-may-bay/<a>-di-<b>/` + sơ đồ trang, 404.

## 0.4.0 – 15/12/2026
- Cổng VNPay/payOS, thông báo Telegram, nhắc bay, mặt vé, menu "Vận hành vé" (việc hôm nay, đổi/hoàn, đối soát, số liệu, hóa đơn, nhật ký), vai trò kế toán/CSKH.

## 0.3.0 – 15/12/2026
- Kết nối API vé máy bay (tìm, chọn, giữ chỗ không tự xuất, xuất vé, tra cứu, hủy), phí dịch vụ, hạn mức giữ chỗ, cổng xuất vé có hạn mức, đối soát 15 phút.
