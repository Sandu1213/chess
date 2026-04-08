import type { Metadata } from "next";
import { LocaleProvider } from "@/components/locale-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Knightline Chess Arena",
  description:
    "\u652f\u6301 AI \u966a\u7ec3\u3001\u771f\u4eba\u5bf9\u6218\u548c\u6392\u884c\u699c\u7684 Next.js \u56fd\u9645\u8c61\u68cb\u5e73\u53f0\u3002",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
