import { ActionForm } from "@/components/ActionForm";
import { CONSUMER_NAME } from "@/lib/invoice/build";
import { db } from "@/lib/db";
import { customerSaveInvoiceBuyer } from "./actions";

const EDITABLE = ["PAID", "ISSUING", "ISSUED", "ISSUE_UNKNOWN"];
const field = "mt-1 block w-full rounded border border-black/15 px-2 py-1";

/** Thông tin xuất hóa đơn điện tử: khách nhập trước khi hóa đơn được lập, sau đó hiện số hóa đơn. */
export async function InvoiceSection({ order, token }: { order: { id: string; code: string; status: string; contactEmail: string; isInternal: boolean }; token: string }) {
  if (order.isInternal) return null;
  const inv = await db().eInvoice.findUnique({ where: { orderId: order.id } });
  if (inv?.status === "ISSUED") {
    return (
      <section className="mt-4 rounded-lg border border-black/10 p-4 text-sm">
        <h2 className="font-semibold">Hóa đơn điện tử</h2>
        <p className="mt-1">
          Số {inv.providerInvoiceNo} · mã tra cứu <span className="font-mono">{inv.lookupCode}</span>
          {inv.lookupUrl && (
            <>
              {" "}
              ·{" "}
              <a href={inv.lookupUrl} target="_blank" rel="noopener noreferrer" className="text-brand underline">
                tra cứu
              </a>
            </>
          )}
        </p>
        <p className="text-muted">Người mua: {inv.buyerName}{inv.buyerTaxCode ? ` · MST ${inv.buyerTaxCode}` : ""}</p>
      </section>
    );
  }
  if (!EDITABLE.includes(order.status) || (inv && inv.status !== "PENDING")) return null;
  const company = inv?.buyerType === "COMPANY";
  return (
    <section className="mt-4 rounded-lg border border-black/10 p-4 text-sm">
      <h2 className="font-semibold">Thông tin xuất hóa đơn</h2>
      <p className="mt-1 text-muted">
        {inv
          ? `Hiện xuất cho: ${inv.buyerName}${inv.buyerTaxCode ? ` (MST ${inv.buyerTaxCode})` : ""}.`
          : `Không nhập thì hóa đơn ghi "${CONSUMER_NAME}".`}{" "}
        Có thể sửa tới khi hóa đơn được lập (khoảng 1 giờ sau khi xuất vé).
      </p>
      <details className="mt-2" open={company}>
        <summary className="cursor-pointer text-brand">Nhập thông tin công ty / cá nhân</summary>
        <ActionForm action={customerSaveInvoiceBuyer} className="mt-2 grid gap-2 sm:grid-cols-2">
          <input type="hidden" name="code" value={order.code} />
          <input type="hidden" name="t" value={token} />
          <label className="sm:col-span-2">
            <input type="radio" name="buyerType" value="COMPANY" defaultChecked={company || !inv} /> Công ty{" "}
            <input type="radio" name="buyerType" value="PERSONAL" defaultChecked={inv?.buyerType === "PERSONAL"} className="ml-4" /> Cá nhân
          </label>
          <label className="sm:col-span-2">
            Tên đơn vị / họ tên
            <input name="name" defaultValue={inv && inv.buyerName !== CONSUMER_NAME ? inv.buyerName : ""} maxLength={200} className={field} />
          </label>
          <label>
            Mã số thuế
            <input name="taxCode" defaultValue={inv?.buyerTaxCode ?? ""} inputMode="numeric" maxLength={14} className={field} />
          </label>
          <label>
            Số định danh cá nhân (không bắt buộc)
            <input name="idNumber" defaultValue={inv?.buyerIdNumber ?? ""} inputMode="numeric" maxLength={12} className={field} />
          </label>
          <label className="sm:col-span-2">
            Địa chỉ
            <input name="address" defaultValue={inv?.buyerAddress ?? ""} maxLength={300} className={field} />
          </label>
          <label className="sm:col-span-2">
            Email nhận hóa đơn
            <input name="email" type="email" required defaultValue={inv?.buyerEmail ?? order.contactEmail} className={field} />
          </label>
          <div>
            <button className="rounded bg-brand px-3 py-1 text-white">Lưu</button>
          </div>
        </ActionForm>
      </details>
    </section>
  );
}
