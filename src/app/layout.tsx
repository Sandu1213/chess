import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Knightline Chess Arena",
  description: "在线国际象棋对局、账号积分与排行榜。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
