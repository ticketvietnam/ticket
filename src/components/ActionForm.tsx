"use client";

import { useActionState } from "react";

export type FormState = { error?: string; ok?: string };

/** Form gọi server action, hiện thông báo lỗi/thành công ngay dưới form. */
export function ActionForm({
  action,
  children,
  className,
  confirm,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
  /** Hỏi lại trước khi gửi (thao tác không hoàn tác được). */
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state.error && <p className="mt-1 text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="mt-1 text-sm text-green-700">{state.ok}</p>}
    </form>
  );
}
