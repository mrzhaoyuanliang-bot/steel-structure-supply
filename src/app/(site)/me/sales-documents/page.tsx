"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  FileText,
  PackageCheck,
  Truck,
  Send,
  ReceiptText,
  Wallet,
  Plus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

const cards = [
  {
    title: "合同列表",
    desc: "查看和管理销售合同。",
    href: "/favorites/contracts",
    icon: <FileText size={18} />,
  },
  {
    title: "留货单列表",
    desc: "查看合同下游留货记录。",
    href: "/favorites/hold-orders",
    icon: <PackageCheck size={18} />,
  },
  {
    title: "装车单列表",
    desc: "查看留货后的装车单。",
    href: "/favorites/loading-orders",
    icon: <Truck size={18} />,
  },
  {
    title: "发货单列表",
    desc: "查看正式发货记录。",
    href: "/favorites/delivery-orders",
    icon: <Send size={18} />,
  },
  {
    title: "结算单列表",
    desc: "查看发货后的结算单。",
    href: "/favorites/settlement-orders",
    icon: <ReceiptText size={18} />,
  },
  {
    title: "回款列表",
    desc: "预留回款记录入口。",
    href: "/favorites/receivables",
    icon: <Wallet size={18} />,
  },
] as const;

export default function SalesDocumentsPage() {
  const router = useRouter();
  const [checkingPermission, setCheckingPermission] = useState(true);
  const [canAccess, setCanAccess] = useState(false);

  useEffect(() => {
    let alive = true;

    const loadPermission = async () => {
      try {
        const res = await fetch("/api/auth/feature-permissions", {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("权限校验失败");
        }
        const data = await res.json().catch(() => ({}));
        const allowed = data?.ok && data?.permissions?.["sales.documents"] === true;
        if (!alive) return;
        if (!allowed) {
          router.replace("/me");
          return;
        }
        setCanAccess(true);
      } catch {
        if (!alive) return;
        router.replace("/me");
      } finally {
        if (alive) {
          setCheckingPermission(false);
        }
      }
    };

    void loadPermission();
    return () => {
      alive = false;
    };
  }, [router]);

  if (checkingPermission) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-gray-50 to-green-50 px-4 py-10">
        <div className="mx-auto max-w-5xl rounded-2xl border border-gray-100 bg-white px-6 py-12 text-center text-sm text-gray-500 shadow-sm">
          正在校验销售单据权限...
        </div>
      </main>
    );
  }

  if (!canAccess) return null;

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-green-50 px-4 py-10">
      <div className="mx-auto max-w-5xl">
        <div className="rounded-2xl border border-gray-100 bg-white px-6 py-6 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="text-sm text-gray-500">我的中心</div>
              <h1 className="mt-1 text-3xl font-extrabold text-gray-900">销售单据</h1>
              <div className="mt-2 text-sm text-gray-500">
                按销售链路集中查看合同、留货、装车、发货、结算和回款。
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                onClick={() => router.push("/me")}
                className="h-9 rounded-full px-4 text-sm font-semibold"
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                返回我的中心
              </Button>
              <Button asChild className="h-9 rounded-full px-4 text-sm font-semibold">
                <Link href="/favorites/contracts/create">
                  <Plus className="mr-1 h-4 w-4" />
                  新建合同
                </Link>
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => (
            <Link key={card.href} href={card.href} className="block">
              <div className="flex h-full flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-green-400 hover:shadow-md">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-50 text-green-600">
                    {card.icon}
                  </div>
                  <div className="text-base font-bold text-gray-900">{card.title}</div>
                </div>
                <div className="mt-4 text-sm text-gray-500">{card.desc}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
