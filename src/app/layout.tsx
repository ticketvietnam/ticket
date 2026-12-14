import type { Metadata, Viewport } from "next";
import { siteUrl } from "@/lib/site/url";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: "ticketvietnam · Vé máy bay, du thuyền, vé tham quan", template: "%s · ticketvietnam" },
  description: "Vé máy bay, du thuyền và vé tham quan tại Việt Nam. Giá minh bạch, thanh toán VNPay hoặc VietQR.",
  applicationName: "ticketvietnam",
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "ticketvietnam",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "ticketvietnam" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  appleWebApp: { title: "ticketvietnam" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0b63ce",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
