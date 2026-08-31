import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PSR 产品选品审核系统",
  description: "Product Selection Review System - 产品选品、分配、审核与复审管理",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
