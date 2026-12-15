"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded bg-brand px-3 py-1 text-white">
      In vé
    </button>
  );
}
