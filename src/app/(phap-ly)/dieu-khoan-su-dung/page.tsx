import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BusinessValue } from "@/components/site/BusinessFacts";

export const metadata: Metadata = { title: "Điều khoản sử dụng" };

export default function TermsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Điều khoản sử dụng</h1>
      <p>
        Khi sử dụng website ticketvietnam để tìm, giữ chỗ và mua vé, bạn đồng ý với các điều khoản dưới đây. Điều khoản
        được áp dụng cùng <Link href="/chinh-sach-bao-mat" className="text-brand underline">Chính sách bảo mật</Link>,{" "}
        <Link href="/chinh-sach-doi-hoan-ve" className="text-brand underline">Chính sách đổi, hủy và hoàn vé</Link> và{" "}
        <Link href="/chinh-sach-thanh-toan" className="text-brand underline">Chính sách thanh toán và giao vé</Link>.
      </p>

      <h2 className="pt-2 text-lg font-semibold">1. Vai trò của chúng tôi</h2>
      <p>
        Chúng tôi là đại lý bán vé: nhận yêu cầu đặt chỗ của bạn, chuyển tới hãng hàng không (hoặc nhà cung cấp dịch
        vụ) và thu hộ tiền vé. Hợp đồng vận chuyển được xác lập giữa bạn và hãng khi vé được xuất. Điều lệ vận chuyển,
        điều kiện hạng giá, hành lý, đổi và hoàn vé do hãng quy định.
      </p>

      <h2 className="pt-2 text-lg font-semibold">2. Quy trình đặt vé</h2>
      <ol className="list-inside list-decimal space-y-1">
        <li>Bạn tìm chuyến, chọn hành trình. Giá được kiểm tra lại với hãng trước khi nhập hành khách.</li>
        <li>Bạn nhập thông tin hành khách và liên hệ. Hệ thống giữ chỗ với hãng và gửi email kèm hạn giữ chỗ.</li>
        <li>Bạn thanh toán trước hạn giữ chỗ. Quá hạn, chỗ tự hủy và không phát sinh chi phí.</li>
        <li>Sau khi nhận tiền, chúng tôi xuất vé và gửi số vé qua email, đồng thời hiện trong trang đơn.</li>
      </ol>
      <p>
        Hợp đồng mua vé giữa bạn và chúng tôi được giao kết khi chúng tôi xác nhận đã nhận thanh toán. Nếu vì lý do
        khách quan không xuất được vé (hãng hủy chỗ, hết chỗ, lỗi hệ thống hãng), chúng tôi hoàn lại toàn bộ số tiền đã
        thanh toán.
      </p>

      <h2 className="pt-2 text-lg font-semibold">3. Trách nhiệm của bạn</h2>
      <ul className="list-inside list-disc space-y-1">
        <li>Nhập đúng họ tên hành khách như trên giấy tờ tùy thân (CCCD, hộ chiếu), đúng ngày sinh và loại hành khách.</li>
        <li>Cung cấp email và số điện thoại liên hệ đang dùng để nhận vé và thông báo thay đổi lịch bay.</li>
        <li>Mang giấy tờ hợp lệ, có mặt tại sân bay đúng giờ theo quy định của hãng.</li>
        <li>Không dùng website để đặt chỗ ảo, đầu cơ hoặc thử thẻ thanh toán.</li>
      </ul>

      <h2 className="pt-2 text-lg font-semibold">4. Giá và phí</h2>
      <p>
        Giá hiển thị là tổng tiền bạn trả cho toàn bộ hành khách, đã gồm thuế, phí sân bay và phí dịch vụ của chúng
        tôi. Giá chỉ được đảm bảo sau khi giữ chỗ thành công; trước đó hãng có thể thay đổi giá hoặc hết chỗ, khi đó hệ
        thống thông báo giá mới để bạn quyết định.
      </p>

      <h2 className="pt-2 text-lg font-semibold">5. Giới hạn trách nhiệm</h2>
      <p>
        Chúng tôi không chịu trách nhiệm về việc hãng thay đổi lịch bay, chậm hoặc hủy chuyến, từ chối vận chuyển; các
        quyền lợi khi đó theo quy định của hãng và pháp luật về hàng không. Chúng tôi hỗ trợ bạn liên hệ hãng và làm thủ
        tục đổi, hoàn theo điều kiện vé.
      </p>

      <h2 className="pt-2 text-lg font-semibold">6. Liên hệ và khiếu nại</h2>
      <p>
        Email:{" "}
        <Suspense fallback="...">
          <BusinessValue field="email" />
        </Suspense>{" "}
        · Điện thoại:{" "}
        <Suspense fallback="...">
          <BusinessValue field="phone" />
        </Suspense>
        . Quy trình xem tại{" "}
        <Link href="/giai-quyet-khieu-nai" className="text-brand underline">
          Giải quyết khiếu nại
        </Link>
        .
      </p>

      <h2 className="pt-2 text-lg font-semibold">7. Luật áp dụng</h2>
      <p>
        Điều khoản này tuân theo pháp luật Việt Nam, gồm Luật Thương mại điện tử, Luật Bảo vệ quyền lợi người tiêu dùng
        và các văn bản hướng dẫn. Tranh chấp được ưu tiên giải quyết bằng thương lượng; không thành thì đưa ra cơ quan có
        thẩm quyền tại Việt Nam.
      </p>
    </>
  );
}
