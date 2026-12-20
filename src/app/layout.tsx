import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { RegisterSW } from "@/components/RegisterSW";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "OneStack", template: "%s | OneStack" },
  description: "Import a repo, wire up its database, API keys and secrets, and go live from one dashboard.",
  icons: { icon: "/favicon.svg", apple: "/png/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "OneStack", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
