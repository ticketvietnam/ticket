<?php
if (!defined('ABSPATH')) exit;

/** Nội dung trang pháp lý (chép từ bản Next.js, cập nhật 14/12/2026). Chỉ tạo khi chưa có trang cùng đường dẫn. */
function tvn_legal_pages() {
    return [
        'dieu-khoan-su-dung' => ["Điều khoản sử dụng", <<<'HTML'
<p> Khi sử dụng website ticketvietnam để tìm, giữ chỗ và mua vé, bạn đồng ý với các điều khoản dưới đây. Điều khoản được áp dụng cùng <a href="/chinh-sach-bao-mat">Chính sách bảo mật</a>, <a href="/chinh-sach-doi-hoan-ve">Chính sách đổi, hủy và hoàn vé</a> và <a href="/chinh-sach-thanh-toan">Chính sách thanh toán và giao vé</a>. </p>
<h2>1. Vai trò của chúng tôi</h2>
<p> Chúng tôi là đại lý bán vé: nhận yêu cầu đặt chỗ của bạn, chuyển tới hãng hàng không (hoặc nhà cung cấp dịch vụ) và thu hộ tiền vé. Hợp đồng vận chuyển được xác lập giữa bạn và hãng khi vé được xuất. Điều lệ vận chuyển, điều kiện hạng giá, hành lý, đổi và hoàn vé do hãng quy định. </p>
<h2>2. Quy trình đặt vé</h2>
<ol>
<li>Bạn tìm chuyến, chọn hành trình. Giá được kiểm tra lại với hãng trước khi nhập hành khách.</li>
<li>Bạn nhập thông tin hành khách và liên hệ. Hệ thống giữ chỗ với hãng và gửi email kèm hạn giữ chỗ.</li>
<li>Bạn thanh toán trước hạn giữ chỗ. Quá hạn, chỗ tự hủy và không phát sinh chi phí.</li>
<li>Sau khi nhận tiền, chúng tôi xuất vé và gửi số vé qua email, đồng thời hiện trong trang đơn.</li>
</ol>
<p> Hợp đồng mua vé giữa bạn và chúng tôi được giao kết khi chúng tôi xác nhận đã nhận thanh toán. Nếu vì lý do khách quan không xuất được vé (hãng hủy chỗ, hết chỗ, lỗi hệ thống hãng), chúng tôi hoàn lại toàn bộ số tiền đã thanh toán. </p>
<h2>3. Trách nhiệm của bạn</h2>
<ul>
<li>Nhập đúng họ tên hành khách như trên giấy tờ tùy thân (CCCD, hộ chiếu), đúng ngày sinh và loại hành khách.</li>
<li>Cung cấp email và số điện thoại liên hệ đang dùng để nhận vé và thông báo thay đổi lịch bay.</li>
<li>Mang giấy tờ hợp lệ, có mặt tại sân bay đúng giờ theo quy định của hãng.</li>
<li>Không dùng website để đặt chỗ ảo, đầu cơ hoặc thử thẻ thanh toán.</li>
</ul>
<h2>4. Giá và phí</h2>
<p> Giá hiển thị là tổng tiền bạn trả cho toàn bộ hành khách, đã gồm thuế, phí sân bay và phí dịch vụ của chúng tôi. Giá chỉ được đảm bảo sau khi giữ chỗ thành công; trước đó hãng có thể thay đổi giá hoặc hết chỗ, khi đó hệ thống thông báo giá mới để bạn quyết định. </p>
<h2>5. Giới hạn trách nhiệm</h2>
<p> Chúng tôi không chịu trách nhiệm về việc hãng thay đổi lịch bay, chậm hoặc hủy chuyến, từ chối vận chuyển; các quyền lợi khi đó theo quy định của hãng và pháp luật về hàng không. Chúng tôi hỗ trợ bạn liên hệ hãng và làm thủ tục đổi, hoàn theo điều kiện vé. </p>
<h2>6. Liên hệ và khiếu nại</h2>
<p> Email: [tvn_business field="email"] · Điện thoại: [tvn_business field="phone"] . Quy trình xem tại <a href="/giai-quyet-khieu-nai">Giải quyết khiếu nại </a> . </p>
<h2>7. Luật áp dụng</h2>
<p> Điều khoản này tuân theo pháp luật Việt Nam, gồm Luật Thương mại điện tử, Luật Bảo vệ quyền lợi người tiêu dùng và các văn bản hướng dẫn. Tranh chấp được ưu tiên giải quyết bằng thương lượng; không thành thì đưa ra cơ quan có thẩm quyền tại Việt Nam. </p>
HTML],
        'chinh-sach-bao-mat' => ["Chính sách bảo mật và bảo vệ dữ liệu cá nhân", <<<'HTML'
<p> Chính sách này cho biết chúng tôi thu thập, sử dụng, lưu trữ và chia sẻ dữ liệu cá nhân của bạn như thế nào khi bạn đặt vé, theo Luật Bảo vệ dữ liệu cá nhân và các văn bản hướng dẫn. </p>
<h2>1. Dữ liệu chúng tôi thu thập</h2>
<ul>
<li>Người liên hệ: họ tên, email, số điện thoại.</li>
<li>Hành khách: họ tên, giới tính, ngày sinh, loại hành khách; với chuyến quốc tế thêm quốc tịch, số và hạn hộ chiếu.</li>
<li>Giao dịch: mã đơn, hành trình, số tiền, mã giao dịch của cổng thanh toán. Chúng tôi không lưu số thẻ ngân hàng.</li>
<li>Kỹ thuật: địa chỉ IP và thời gian truy cập, chỉ để chống gian lận và bảo đảm an toàn hệ thống.</li>
</ul>
<h2>2. Mục đích xử lý</h2>
<ul>
<li>Giữ chỗ, xuất vé, gửi vé và thông báo thay đổi lịch bay (thực hiện hợp đồng).</li>
<li>Nhận thanh toán, đối soát, hoàn tiền, xuất hóa đơn điện tử (nghĩa vụ pháp lý về kế toán, thuế).</li>
<li>Hỗ trợ khách hàng và giải quyết khiếu nại.</li>
</ul>
<p>Chúng tôi không bán dữ liệu cá nhân và không gửi quảng cáo khi chưa có sự đồng ý riêng của bạn.</p>
<h2>3. Bên nhận dữ liệu</h2>
<ul>
<li>Hãng hàng không và đối tác hệ thống đặt chỗ: dữ liệu hành khách cần cho đặt chỗ và xuất vé.</li>
<li>Cổng thanh toán (VNPay, payOS): mã đơn và số tiền để xử lý thanh toán.</li>
<li>Nhà cung cấp dịch vụ email và hóa đơn điện tử: email, tên, thông tin xuất hóa đơn.</li>
<li>Cơ quan nhà nước có thẩm quyền khi có yêu cầu theo quy định pháp luật.</li>
</ul>
<h2>4. Lưu trữ và bảo vệ</h2>
<p> Dữ liệu lưu trên máy chủ có tường lửa, kết nối mã hóa HTTPS, sao lưu hằng ngày. Đường link xem đơn chứa mã truy cập riêng; chúng tôi chỉ lưu dạng băm của mã này để đối chiếu. Dữ liệu đơn hàng được lưu trong thời hạn pháp luật kế toán yêu cầu, sau đó được xóa hoặc ẩn danh. </p>
<h2>5. Quyền của bạn</h2>
<p> Bạn có quyền được biết, đồng ý, truy cập, chỉnh sửa, yêu cầu xóa, hạn chế xử lý, phản đối xử lý và rút lại sự đồng ý đối với dữ liệu của mình, trừ trường hợp pháp luật yêu cầu lưu giữ. Gửi yêu cầu tới [tvn_business field="dpoContact"] ; chúng tôi phản hồi trong thời hạn pháp luật quy định. </p>
<h2>6. Cookie</h2>
<p> Website chỉ dùng cookie cần thiết cho hoạt động (phiên đăng nhập quản trị). Chúng tôi không dùng cookie quảng cáo hay theo dõi của bên thứ ba. </p>
HTML],
        'chinh-sach-doi-hoan-ve' => ["Chính sách đổi, hủy và hoàn vé", <<<'HTML'
<h2>1. Trước khi thanh toán</h2>
<p> Chỗ đang giữ chưa phát sinh chi phí. Bạn có thể tự hủy chỗ giữ trong trang đơn hoặc để chỗ tự hủy khi hết hạn. </p>
<h2>2. Đã thanh toán nhưng chưa xuất được vé</h2>
<p> Nếu hãng hủy chỗ, hết chỗ hoặc vé không xuất được vì lý do không phải do bạn, chúng tôi hoàn 100% số tiền đã thanh toán về đúng tài khoản hoặc phương thức đã dùng, trong vòng 7 ngày làm việc kể từ khi xác nhận. </p>
<h2>3. Vé đã xuất</h2>
<p> Vé đã xuất được đổi hoặc hoàn theo điều kiện hạng giá của hãng (hiển thị khi chọn chuyến). Nhiều hạng giá rẻ không được hoàn. Khi được phép, số tiền hoàn bằng: </p>
<p> Tiền hoàn = số tiền hãng hoàn lại − phí hoàn/đổi của hãng − phí xử lý của chúng tôi (nếu có, báo trước khi bạn xác nhận). </p>
<p> Gửi yêu cầu đổi hoặc hoàn kèm mã đơn qua <a href="/giai-quyet-khieu-nai">email hoặc hotline </a> . Nhân viên báo phí chính xác để bạn xác nhận trước khi thực hiện. Yêu cầu phải gửi trước giờ khởi hành theo quy định của hãng (thường ít nhất 3 tiếng với chuyến nội địa). </p>
<h2>4. Đổi tên, sửa thông tin</h2>
<p> Hầu hết hãng không cho đổi tên hành khách sau khi xuất vé. Sai chính tả nhỏ có thể được sửa tùy hãng và có thể mất phí. Liên hệ ngay khi phát hiện sai sót. </p>
<h2>5. Hãng thay đổi hoặc hủy chuyến</h2>
<p> Khi hãng đổi giờ bay hoặc hủy chuyến, chúng tôi thông báo qua email và hỗ trợ bạn chọn chuyến thay thế hoặc hoàn vé theo chính sách của hãng, không thu phí xử lý. </p>
<h2>6. Thời gian hoàn tiền</h2>
<p> Chúng tôi chuyển tiền trong 7 ngày làm việc kể từ khi hãng xác nhận hoàn. Thời gian tiền về tài khoản tùy ngân hàng. Với vé hãng hoàn chậm, chúng tôi thông báo tiến độ qua email. </p>
HTML],
        'chinh-sach-thanh-toan' => ["Chính sách thanh toán và giao vé", <<<'HTML'
<h2>1. Phương thức thanh toán</h2>
<ul>
<li>VNPay: thẻ ATM nội địa, thẻ quốc tế, ví và ứng dụng ngân hàng hỗ trợ VNPay-QR.</li>
<li>payOS: chuyển khoản qua mã VietQR, xác nhận tự động.</li>
</ul>
<p> Thông tin thẻ do cổng thanh toán xử lý; website không nhận và không lưu số thẻ. Số tiền thanh toán đúng bằng tổng tiền trong đơn, không thu thêm phí cổng thanh toán. </p>
<h2>2. Thời hạn thanh toán</h2>
<p> Bạn cần thanh toán trước hạn giữ chỗ ghi trong đơn. Mỗi lần mở trang thanh toán có hiệu lực 15 phút. Tiền nhận sau khi chỗ đã hết hạn sẽ được hoàn lại đầy đủ. </p>
<h2>3. Giao vé</h2>
<p> Vé máy bay là vé điện tử. Sau khi nhận tiền, vé thường được xuất trong vài phút; số vé và mã đặt chỗ được gửi qua email và hiện trong trang đơn. Nếu sau 2 giờ trong giờ hỗ trợ bạn chưa nhận vé, vui lòng liên hệ chúng tôi. </p>
<h2>4. Hóa đơn</h2>
<p> Chúng tôi xuất hóa đơn điện tử cho phần phí dịch vụ và theo quy định với từng loại vé. Cần hóa đơn công ty, vui lòng gửi tên, mã số thuế, địa chỉ kèm mã đơn; hóa đơn được gửi qua email. </p>
HTML],
        'giai-quyet-khieu-nai' => ["Cơ chế giải quyết khiếu nại", <<<'HTML'
<ol>
<li> Gửi khiếu nại kèm mã đơn tới email [tvn_business field="email"] hoặc gọi [tvn_business field="phone"] ( [tvn_business field="supportHours"] ). </li>
<li>Chúng tôi xác nhận đã nhận khiếu nại trong 24 giờ làm việc.</li>
<li> Chúng tôi kiểm tra với hãng hoặc cổng thanh toán và trả lời kết quả trong 7 ngày làm việc. Vụ việc cần hãng xác minh có thể lâu hơn; khi đó chúng tôi báo tiến độ qua email. </li>
<li> Nếu không đồng ý với kết quả, bạn có thể đề nghị cơ quan bảo vệ quyền lợi người tiêu dùng hoặc tòa án có thẩm quyền giải quyết theo Luật Bảo vệ quyền lợi người tiêu dùng. </li>
</ol>
<p> Khiếu nại về chất lượng dịch vụ vận chuyển (chậm, hủy chuyến, hành lý) do hãng hàng không giải quyết theo điều lệ vận chuyển; chúng tôi chuyển yêu cầu và theo dõi giúp bạn. </p>
HTML],
        'thong-tin-doanh-nghiep' => ["Thông tin doanh nghiệp", <<<'HTML'
<p> Website ticketvietnam là website thương mại điện tử bán vé máy bay, vé du thuyền và vé tham quan, do doanh nghiệp dưới đây sở hữu và vận hành. </p>
<section> Đang tải...</p>}> [tvn_business] </section>
<p> Vé máy bay được đặt qua hệ thống đặt chỗ của các hãng hàng không thông qua đối tác cung cấp dịch vụ. Điều kiện vé (hành lý, đổi, hoàn) theo quy định của hãng cho từng hạng giá và được hiển thị trước khi khách thanh toán. </p>
HTML],
    ];
}
