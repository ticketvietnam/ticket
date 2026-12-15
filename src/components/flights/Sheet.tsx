"use client";

import { useEffect, useRef } from "react";

/**
 * Bảng chọn của ô tìm chuyến: trên điện thoại trượt lên từ đáy màn hình, trên máy tính
 * là hộp nổi ngay dưới ô (cha cần `relative`). Đóng bằng Esc, bấm ra ngoài hoặc nút Xong.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  align = "left",
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  align?: "left" | "right";
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    // Đưa tiêu điểm vào bảng: ưu tiên phần tử được đánh dấu, không thì chính bảng.
    const target = ref.current?.querySelector<HTMLElement>("[data-autofocus]") ?? ref.current;
    target?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 sm:bg-transparent" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl outline-none sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:mt-2 sm:max-h-none sm:rounded-xl sm:border sm:border-black/10 sm:p-4 ${
          align === "right" ? "sm:right-0" : wide ? "sm:left-0 lg:left-1/2 lg:-translate-x-1/2" : "sm:left-0"
        } ${wide ? "sm:w-[40rem] sm:max-w-[calc(100vw-2rem)]" : "sm:w-80"}`}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-black/15 sm:hidden" aria-hidden="true" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="-mr-2 rounded px-2 py-1 text-sm text-brand hover:bg-brand/10">
            Xong
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
