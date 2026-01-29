// src/components/ClientLayout.tsx
"use client";

import { usePathname } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  // 后台：不渲染 Navbar/Footer
  if (isAdmin) return <>{children}</>;

  // 前台：渲染 Navbar + 顶距 + Footer
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Navbar />
      <main className="flex-1 pt-[68px] md:pt-[72px]">{children}</main>
      <Footer />
    </div>
  );
}
