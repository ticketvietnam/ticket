import { approveIssue, cancelOrder, closeStuckOrder, confirmManualPayment, refreshOrder } from "../actions";

type OrderLike = {
  id: string;
  status: string;
  bookingCode: string | null;
  lastError: string | null;
  issueApprovedBy: string | null;
  tickets: unknown;
};

/** Nút thao tác trên một đơn: dùng chung cho danh sách và trang chi tiết. */
export function OrderActions({ o, owner, ops }: { o: OrderLike; owner: boolean; ops: boolean }) {
  // Kế toán, CSKH chỉ xem (server action cũng chặn).
  if (!ops) return null;
  return (
    <>
      {o.bookingCode && (
        <form action={refreshOrder} className="inline">
          <input type="hidden" name="id" value={o.id} />
          <button className="underline">Kiểm tra</button>
        </form>
      )}
      {o.status === "HOLD_PENDING" && (
        <form action={closeStuckOrder} className="inline">
          <input type="hidden" name="id" value={o.id} />
          <button className="underline" title="Sau khi đã kiểm tra trên Tripota: không có chỗ giữ, hoặc đã hủy tay">
            Đã kiểm tra, đóng đơn
          </button>
        </form>
      )}
      {o.status === "HELD" && (
        <form action={cancelOrder} className="ml-3 inline">
          <input type="hidden" name="id" value={o.id} />
          <button className="text-red-700 underline">Hủy chỗ</button>
        </form>
      )}
      {owner && o.status === "HELD" && (
        <form action={confirmManualPayment} className="mt-2 flex gap-1">
          <input type="hidden" name="id" value={o.id} />
          <input name="ref" required placeholder="Mã giao dịch CK" className="w-32 rounded border border-black/15 px-1 text-xs" />
          <button className="text-xs underline">Đã nhận CK</button>
        </form>
      )}
      {owner && o.status === "PAID" && !o.issueApprovedBy && o.lastError?.includes("duyệt tay") && (
        <form action={approveIssue} className="mt-2">
          <input type="hidden" name="id" value={o.id} />
          <button className="text-xs text-green-700 underline">Duyệt xuất vé</button>
        </form>
      )}
      {o.tickets && (
        <div className="mt-1 font-mono text-xs">
          {(o.tickets as { ticketNumber?: string }[]).map((t) => t.ticketNumber).join(", ")}
        </div>
      )}
    </>
  );
}
