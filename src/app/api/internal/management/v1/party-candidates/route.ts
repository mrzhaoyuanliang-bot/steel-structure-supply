import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import {
  type CustomerPartyCandidateRow,
  type SupplierPartyCandidateRow,
  serializeCustomerPartyCandidate,
  serializeSupplierPartyCandidate,
} from "@/lib/internal-management-api/party-candidates";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildInClause(userIds: number[]) {
  return userIds.map((id) => Number(id)).filter((id) => id > 0).join(",");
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

  const inClause = buildInClause(scope.userIds);
  if (!inClause) {
    return internalManagementSuccess(verification.identity.requestId, {
      customers: [],
      suppliers: [],
    });
  }

  try {
    const [customerRows, supplierRows] = await Promise.all([
      prisma.$queryRawUnsafe<CustomerPartyCandidateRow[]>(
        `
          SELECT
            TRIM(COALESCE(NULLIF(buyer_name, ''), NULLIF(customer_name, ''))) AS name,
            COUNT(*) AS contractCount,
            GROUP_CONCAT(DISTINCT user_id ORDER BY user_id) AS ownerWebsiteUserIds,
            MAX(updated_at) AS latestUpdatedAt
          FROM contract_orders
          WHERE user_id IN (${inClause})
            AND COALESCE(NULLIF(TRIM(buyer_name), ''), NULLIF(TRIM(customer_name), '')) IS NOT NULL
          GROUP BY TRIM(COALESCE(NULLIF(buyer_name, ''), NULLIF(customer_name, '')))
          ORDER BY contractCount DESC, latestUpdatedAt DESC
          LIMIT 500
        `
      ),
      prisma.$queryRawUnsafe<SupplierPartyCandidateRow[]>(
        `
          SELECT
            s.id AS websiteSupplierId,
            s.name,
            s.shortName,
            COUNT(po.id) AS purchaseCount,
            GROUP_CONCAT(DISTINCT po.user_id ORDER BY po.user_id) AS ownerWebsiteUserIds,
            MAX(po.updated_at) AS latestUpdatedAt
          FROM purchase_orders po
          INNER JOIN suppliers s ON s.id = po.supplier_id
          WHERE po.user_id IN (${inClause})
            AND po.status IN ('CONFIRMED', 'COMPLETED')
          GROUP BY s.id, s.name, s.shortName
          ORDER BY purchaseCount DESC, latestUpdatedAt DESC
          LIMIT 500
        `
      ),
    ]);

    return internalManagementSuccess(verification.identity.requestId, {
      customers: customerRows.map(serializeCustomerPartyCandidate),
      suppliers: supplierRows.map(serializeSupplierPartyCandidate),
    });
  } catch (error) {
    console.error("经营系统读取往来单位候选失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取往来单位候选失败",
    });
  }
}
