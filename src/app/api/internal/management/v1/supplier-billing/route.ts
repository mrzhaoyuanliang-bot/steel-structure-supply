import { NextRequest } from "next/server";
import { getSupplierBillingReport } from "@/lib/admin-billing";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import {
  serializeSupplierBillingSummary,
  serializeSupplierBill,
} from "@/lib/internal-management-api/billing";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function positiveInt(value: string | null, fallback: number) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

export async function GET(req: NextRequest) {
  const verification = verifyInternalManagementRequest({
    method: req.method,
    path: req.nextUrl.pathname,
    query: req.nextUrl.searchParams,
    headers: req.headers,
  });
  if (!("identity" in verification)) return internalManagementFailure(verification);

  const scope = await resolveInternalManagementUserScope(
    verification.identity,
    "sales.documents"
  );
  if (!("userIds" in scope)) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: scope.status,
      code: scope.code,
      message: scope.message,
    });
  }

  const page = positiveInt(req.nextUrl.searchParams.get("page"), 1);
  const pageSize = Math.min(100, positiveInt(req.nextUrl.searchParams.get("pageSize"), 20));
  const keyword = String(req.nextUrl.searchParams.get("keyword") || "")
    .trim()
    .toLowerCase();
  const onlyOutstanding = req.nextUrl.searchParams.get("onlyOutstanding") === "true";

  try {
    const report = await getSupplierBillingReport(scope.userIds);
    const filtered = report.suppliers.filter((supplier) => {
      if (onlyOutstanding && supplier.unpaidAmount <= 0) return false;
      if (!keyword) return true;
      return (
        supplier.supplierName.toLowerCase().includes(keyword) ||
        supplier.purchases.some(
          (purchase) =>
            purchase.purchaseNo.toLowerCase().includes(keyword) ||
            String(purchase.contractNo || "")
              .toLowerCase()
              .includes(keyword)
        )
      );
    });
    const start = (page - 1) * pageSize;

    return internalManagementSuccess(verification.identity.requestId, {
      summary: serializeSupplierBillingSummary(report.summary),
      suppliers: filtered.slice(start, start + pageSize).map(serializeSupplierBill),
      pagination: {
        page,
        pageSize,
        total: filtered.length,
        totalPages: Math.ceil(filtered.length / pageSize),
      },
    });
  } catch (error) {
    console.error("经营系统读取供应商账单失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取供应商账单失败",
    });
  }
}
