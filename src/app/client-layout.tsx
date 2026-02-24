// src/app/client-layout.tsx
"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ClientProviders from "@/components/ClientProviders";

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");
  const isHome = pathname === "/";

  // ✅ 后台：不渲染前台壳
  if (isAdmin) {
    return (
      <Suspense>
        <ClientProviders>{children}</ClientProviders>
      </Suspense>
    );
  }

  // ✅ 前台：使用 min-h-screen + flex，让 Footer 始终贴底
  return (
    <Suspense>
      <ClientProviders>
        <div className="min-h-screen bg-gray-50 flex flex-col">
          <Navbar />
          <main className={`flex-1 ${isHome ? "pt-0" : "pt-[68px] md:pt-[72px]"}`}>{children}</main>
          <Footer />
        </div>
      </ClientProviders>
    </Suspense>
  );
}
