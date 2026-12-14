import type { Metadata } from "next";
import { Suspense } from "react";
import { BusinessValue } from "@/components/site/BusinessFacts";

export const metadata: Metadata = { title: "Giải quyết khiếu nại" };

export default function ComplaintPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Cơ chế giải quyết khiếu nại</h1>
      <ol className="list-inside list-decimal space-y-2">
        <li>
          Gửi khiếu nại kèm mã đơn tới email{" "}
          <Suspense fallback="...">
            <BusinessValue field="email" />
          </Suspense>{" "}
          hoặc gọi{" "}
          <Suspense fallback="...">
            <BusinessValue field="phone" />
          </Suspense>{" "}
          (
          <Suspense fallback="...">
            <BusinessValue field="supportHours" />
          </Suspense>
          ).
        </li>
        <li>Chúng tôi xác nhận đã nhận khiếu nại trong 24 giờ làm việc.</li>
        <li>
          Chúng tôi kiểm tra với hãng hoặc cổng thanh toán và trả lời kết quả trong 7 ngày làm việc. Vụ việc cần hãng xác
          minh có thể lâu hơn; khi đó chúng tôi báo tiến độ qua email.
        </li>
        <li>
          Nếu không đồng ý với kết quả, bạn có thể đề nghị cơ quan bảo vệ quyền lợi người tiêu dùng hoặc tòa án có thẩm
          quyền giải quyết theo Luật Bảo vệ quyền lợi người tiêu dùng.
        </li>
      </ol>
      <p>
        Khiếu nại về chất lượng dịch vụ vận chuyển (chậm, hủy chuyến, hành lý) do hãng hàng không giải quyết theo điều lệ
        vận chuyển; chúng tôi chuyển yêu cầu và theo dõi giúp bạn.
      </p>
    </>
  );
}
