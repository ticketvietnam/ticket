import type { Metadata } from "next";
import { Suspense } from "react";
import { BusinessFacts } from "@/components/site/BusinessFacts";

export const metadata: Metadata = { title: "Thông tin doanh nghiệp" };

export default function BusinessPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Thông tin doanh nghiệp</h1>
      <p>
        Website ticketvietnam là website thương mại điện tử bán vé máy bay, vé du thuyền và vé tham quan, do doanh
        nghiệp dưới đây sở hữu và vận hành.
      </p>
      <section className="rounded-lg border border-black/10 p-4 text-sm">
        <Suspense fallback={<p className="text-muted">Đang tải...</p>}>
          <BusinessFacts />
        </Suspense>
      </section>
      <p className="text-sm text-muted">
        Vé máy bay được đặt qua hệ thống đặt chỗ của các hãng hàng không thông qua đối tác cung cấp dịch vụ. Điều kiện
        vé (hành lý, đổi, hoàn) theo quy định của hãng cho từng hạng giá và được hiển thị trước khi khách thanh toán.
      </p>
    </>
  );
}
