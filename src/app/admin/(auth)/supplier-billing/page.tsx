import SupplierBillingBoard from "@/components/admin/billing/SupplierBillingBoard";
import { getSupplierBillingReport } from "@/lib/admin-billing";

export default async function AdminSupplierBillingPage() {
  const report = await getSupplierBillingReport();

  return (
    <div className="space-y-6 p-6">
      <div>
        <div className="text-sm font-semibold text-cyan-700">供应商账单</div>
      </div>
      <SupplierBillingBoard stats={report.stats} suppliers={report.suppliers} />
    </div>
  );
}
