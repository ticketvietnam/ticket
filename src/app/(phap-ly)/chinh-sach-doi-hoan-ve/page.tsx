import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Đổi, hủy và hoàn vé" };

export default function RefundPolicyPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Chính sách đổi, hủy và hoàn vé</h1>

      <h2 className="pt-2 text-lg font-semibold">1. Trước khi thanh toán</h2>
      <p>
        Chỗ đang giữ chưa phát sinh chi phí. Bạn có thể tự hủy chỗ giữ trong trang đơn hoặc để chỗ tự hủy khi hết hạn.
      </p>

      <h2 className="pt-2 text-lg font-semibold">2. Đã thanh toán nhưng chưa xuất được vé</h2>
      <p>
        Nếu hãng hủy chỗ, hết chỗ hoặc vé không xuất được vì lý do không phải do bạn, chúng tôi hoàn 100% số tiền đã
        thanh toán về đúng tài khoản hoặc phương thức đã dùng, trong vòng 7 ngày làm việc kể từ khi xác nhận.
      </p>

      <h2 className="pt-2 text-lg font-semibold">3. Vé đã xuất</h2>
      <p>
        Vé đã xuất được đổi hoặc hoàn theo điều kiện hạng giá của hãng (hiển thị khi chọn chuyến). Nhiều hạng giá rẻ
        không được hoàn. Khi được phép, số tiền hoàn bằng:
      </p>
      <p className="rounded bg-black/5 p-3 text-sm">
        Tiền hoàn = số tiền hãng hoàn lại − phí hoàn/đổi của hãng − phí xử lý của chúng tôi (nếu có, báo trước khi bạn
        xác nhận).
      </p>
      <p>
        Gửi yêu cầu đổi hoặc hoàn kèm mã đơn qua{" "}
        <Link href="/giai-quyet-khieu-nai" className="text-brand underline">
          email hoặc hotline
        </Link>
        . Nhân viên báo phí chính xác để bạn xác nhận trước khi thực hiện. Yêu cầu phải gửi trước giờ khởi hành theo quy
        định của hãng (thường ít nhất 3 tiếng với chuyến nội địa).
      </p>

      <h2 className="pt-2 text-lg font-semibold">4. Đổi tên, sửa thông tin</h2>
      <p>
        Hầu hết hãng không cho đổi tên hành khách sau khi xuất vé. Sai chính tả nhỏ có thể được sửa tùy hãng và có thể
        mất phí. Liên hệ ngay khi phát hiện sai sót.
      </p>

      <h2 className="pt-2 text-lg font-semibold">5. Hãng thay đổi hoặc hủy chuyến</h2>
      <p>
        Khi hãng đổi giờ bay hoặc hủy chuyến, chúng tôi thông báo qua email và hỗ trợ bạn chọn chuyến thay thế hoặc hoàn
        vé theo chính sách của hãng, không thu phí xử lý.
      </p>

      <h2 className="pt-2 text-lg font-semibold">6. Thời gian hoàn tiền</h2>
      <p>
        Chúng tôi chuyển tiền trong 7 ngày làm việc kể từ khi hãng xác nhận hoàn. Thời gian tiền về tài khoản tùy ngân
        hàng. Với vé hãng hoàn chậm, chúng tôi thông báo tiến độ qua email.
      </p>
    </>
  );
}
