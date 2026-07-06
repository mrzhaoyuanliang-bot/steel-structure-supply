import { NextRequest } from "next/server";
import { getContractOwnerUserId } from "@/lib/contracts";
import { listInventoriesByContractId } from "@/lib/inventory";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import { serializeInternalInventoryListItem } from "@/lib/internal-management-api/main-chain";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import {
  isUserIdInInternalScope,
  resolveInternalManagementUserScope,
} from "@/lib/internal-management-api/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(req: NextRequest, context: { params: Promise<{ contractId: string }> }) {
  const verification = verifyInternalManagementRequest({
    method: req.method,
    path: req.nextUrl.pathname,
    query: req.nextUrl.searchParams,
    headers: req.headers,
  });
  if (!("identity" in verification)) return internalManagementFailure(verification);

  const scope = await resolveInternalManagementUserScope(verification.identity, "sales.documents");
  if (!("userIds" in scope)) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: scope.status,
      code: scope.code,
      message: scope.message,
    });
  }

  const { contractId: rawContractId } = await context.params;
  const contractId = parseId(rawContractId);
  if (!contractId) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 400,
      code: "INVALID_REQUEST",
      message: "合同编号无效",
    });
  }

  try {
    const ownerUserId = await getContractOwnerUserId(contractId);
    if (!ownerUserId || !isUserIdInInternalScope(ownerUserId, scope.userIds)) {
      return internalManagementFailure({
        requestId: verification.identity.requestId,
        status: 404,
        code: "RESOURCE_NOT_FOUND",
        message: "合同不存在",
      });
    }

    const rows = await listInventoriesByContractId(ownerUserId, contractId);
    return internalManagementSuccess(verification.identity.requestId, {
      items: rows.map(serializeInternalInventoryListItem),
    });
  } catch (error) {
    console.error("经营系统读取合同库存失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取合同库存失败",
    });
  }
}
