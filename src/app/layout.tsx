import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Knightline Chess Arena",
  description: "现代化国际象棋对战站点，支持机器人对练、悔棋、积分与排行榜。",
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
