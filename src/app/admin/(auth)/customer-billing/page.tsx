import CustomerBillingBoard from "@/components/admin/billing/CustomerBillingBoard";
import { getCustomerBillingReport } from "@/lib/admin-billing";

export default async function AdminCustomerBillingPage() {
  const report = await getCustomerBillingReport();

  return (
    <div className="space-y-6 p-6">
      <div>
        <div className="text-sm font-semibold text-emerald-700">客户账单</div>
        <div className="mt-1 text-xs text-gray-500">
          顶部为经营汇总，客户表按已结算销售单据统计。
        </div>
      </div>
      <CustomerBillingBoard stats={report.stats} customers={report.customers} />
    </div>
  );
}
