// src/app/(site)/budget/page.tsx

import type { Metadata } from "next";
import BudgetPageClient from "@/components/budget/BudgetPageClient";

export const metadata: Metadata = {
  title: "采购与工程材料预算页 | 天津市钢信通商贸有限公司",
  description:
    "支持多行预算、理论重量计算、自动带出报价与金额汇总的钢材材料预算工具，适合贸易商、加工企业与工程采购使用。",
  keywords: ["材料预算", "钢材预算", "理论重量", "采购预算", "工程材料预算"],
};

export default function BudgetPage() {
  return (
    <div className="min-h-screen bg-[#f6f8fb]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <BudgetPageClient />
      </div>
    </div>
  );
}
