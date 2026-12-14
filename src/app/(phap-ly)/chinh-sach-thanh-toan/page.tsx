import type { Metadata } from "next";

export const metadata: Metadata = { title: "Thanh toán và giao vé" };

export default function PaymentPolicyPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Chính sách thanh toán và giao vé</h1>

      <h2 className="pt-2 text-lg font-semibold">1. Phương thức thanh toán</h2>
      <ul className="list-inside list-disc space-y-1">
        <li>VNPay: thẻ ATM nội địa, thẻ quốc tế, ví và ứng dụng ngân hàng hỗ trợ VNPay-QR.</li>
        <li>payOS: chuyển khoản qua mã VietQR, xác nhận tự động.</li>
      </ul>
      <p>
        Thông tin thẻ do cổng thanh toán xử lý; website không nhận và không lưu số thẻ. Số tiền thanh toán đúng bằng
        tổng tiền trong đơn, không thu thêm phí cổng thanh toán.
      </p>

      <h2 className="pt-2 text-lg font-semibold">2. Thời hạn thanh toán</h2>
      <p>
        Bạn cần thanh toán trước hạn giữ chỗ ghi trong đơn. Mỗi lần mở trang thanh toán có hiệu lực 15 phút. Tiền nhận
        sau khi chỗ đã hết hạn sẽ được hoàn lại đầy đủ.
      </p>

      <h2 className="pt-2 text-lg font-semibold">3. Giao vé</h2>
      <p>
        Vé máy bay là vé điện tử. Sau khi nhận tiền, vé thường được xuất trong vài phút; số vé và mã đặt chỗ được gửi
        qua email và hiện trong trang đơn. Nếu sau 2 giờ trong giờ hỗ trợ bạn chưa nhận vé, vui lòng liên hệ chúng tôi.
      </p>

      <h2 className="pt-2 text-lg font-semibold">4. Hóa đơn</h2>
      <p>
        Chúng tôi xuất hóa đơn điện tử cho phần phí dịch vụ và theo quy định với từng loại vé. Cần hóa đơn công ty, vui lòng gửi
        tên, mã số thuế, địa chỉ kèm mã đơn; hóa đơn được gửi qua email.
      </p>
    </>
  );
}
