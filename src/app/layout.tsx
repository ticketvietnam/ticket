import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ticketvietnam", template: "%s · ticketvietnam" },
  description: "Vé máy bay, du thuyền và vé tham quan tại Việt Nam.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
