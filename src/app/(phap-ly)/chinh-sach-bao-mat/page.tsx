import type { Metadata } from "next";
import { Suspense } from "react";
import { BusinessValue } from "@/components/site/BusinessFacts";

export const metadata: Metadata = { title: "Chính sách bảo mật" };

export default function PrivacyPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Chính sách bảo mật và bảo vệ dữ liệu cá nhân</h1>
      <p>
        Chính sách này cho biết chúng tôi thu thập, sử dụng, lưu trữ và chia sẻ dữ liệu cá nhân của bạn như thế nào khi
        bạn đặt vé, theo Luật Bảo vệ dữ liệu cá nhân và các văn bản hướng dẫn.
      </p>

      <h2 className="pt-2 text-lg font-semibold">1. Dữ liệu chúng tôi thu thập</h2>
      <ul className="list-inside list-disc space-y-1">
        <li>Người liên hệ: họ tên, email, số điện thoại.</li>
        <li>Hành khách: họ tên, giới tính, ngày sinh, loại hành khách; với chuyến quốc tế thêm quốc tịch, số và hạn hộ chiếu.</li>
        <li>Giao dịch: mã đơn, hành trình, số tiền, mã giao dịch của cổng thanh toán. Chúng tôi không lưu số thẻ ngân hàng.</li>
        <li>Kỹ thuật: địa chỉ IP và thời gian truy cập, chỉ để chống gian lận và bảo đảm an toàn hệ thống.</li>
      </ul>

      <h2 className="pt-2 text-lg font-semibold">2. Mục đích xử lý</h2>
      <ul className="list-inside list-disc space-y-1">
        <li>Giữ chỗ, xuất vé, gửi vé và thông báo thay đổi lịch bay (thực hiện hợp đồng).</li>
        <li>Nhận thanh toán, đối soát, hoàn tiền, xuất hóa đơn điện tử (nghĩa vụ pháp lý về kế toán, thuế).</li>
        <li>Hỗ trợ khách hàng và giải quyết khiếu nại.</li>
      </ul>
      <p>Chúng tôi không bán dữ liệu cá nhân và không gửi quảng cáo khi chưa có sự đồng ý riêng của bạn.</p>

      <h2 className="pt-2 text-lg font-semibold">3. Bên nhận dữ liệu</h2>
      <ul className="list-inside list-disc space-y-1">
        <li>Hãng hàng không và đối tác hệ thống đặt chỗ: dữ liệu hành khách cần cho đặt chỗ và xuất vé.</li>
        <li>Cổng thanh toán (VNPay, payOS): mã đơn và số tiền để xử lý thanh toán.</li>
        <li>Nhà cung cấp dịch vụ email và hóa đơn điện tử: email, tên, thông tin xuất hóa đơn.</li>
        <li>Cơ quan nhà nước có thẩm quyền khi có yêu cầu theo quy định pháp luật.</li>
      </ul>

      <h2 className="pt-2 text-lg font-semibold">4. Lưu trữ và bảo vệ</h2>
      <p>
        Dữ liệu lưu trên máy chủ có tường lửa, kết nối mã hóa HTTPS, sao lưu hằng ngày. Đường link xem đơn chứa mã truy
        cập riêng; chúng tôi chỉ lưu dạng băm của mã này để đối chiếu. Dữ liệu đơn hàng được lưu trong thời hạn pháp luật
        kế toán yêu cầu, sau đó được xóa hoặc ẩn danh.
      </p>

      <h2 className="pt-2 text-lg font-semibold">5. Quyền của bạn</h2>
      <p>
        Bạn có quyền được biết, đồng ý, truy cập, chỉnh sửa, yêu cầu xóa, hạn chế xử lý, phản đối xử lý và rút lại sự
        đồng ý đối với dữ liệu của mình, trừ trường hợp pháp luật yêu cầu lưu giữ. Gửi yêu cầu tới{" "}
        <Suspense fallback="...">
          <BusinessValue field="dpoContact" />
        </Suspense>
        ; chúng tôi phản hồi trong thời hạn pháp luật quy định.
      </p>

      <h2 className="pt-2 text-lg font-semibold">6. Cookie</h2>
      <p>
        Website chỉ dùng cookie cần thiết cho hoạt động (phiên đăng nhập quản trị). Chúng tôi không dùng cookie quảng
        cáo hay theo dõi của bên thứ ba.
      </p>
    </>
  );
}
