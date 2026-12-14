/** Logo: biểu tượng máy bay trong ô vuông bo góc + chữ ticketvietnam. */
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--brand)" />
      {/* Biểu tượng "flight" của Material Icons (Apache 2.0), xoay 45°. */}
      <path
        fill="#fff"
        transform="translate(4 4) rotate(45 12 12)"
        d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
      />
    </svg>
  );
}

export function Logo({ suffix }: { suffix?: string }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <LogoMark />
      <span>
        ticket<span className="text-brand">vietnam</span>
        {suffix && <span className="font-normal text-muted"> · {suffix}</span>}
      </span>
    </span>
  );
}
