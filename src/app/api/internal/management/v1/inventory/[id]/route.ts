import { NextRequest } from "next/server";
import { getInventoryById } from "@/lib/inventory";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import { serializeInternalInventoryDetail } from "@/lib/internal-management-api/main-chain";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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

  const { id: rawId } = await context.params;
  const inventoryId = parseId(rawId);
  if (!inventoryId) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 400,
      code: "INVALID_REQUEST",
      message: "库存编号无效",
    });
  }

  try {
    for (const userId of scope.userIds) {
      const inventory = await getInventoryById(userId, inventoryId);
      if (inventory) {
        return internalManagementSuccess(
          verification.identity.requestId,
          serializeInternalInventoryDetail(inventory)
        );
      }
    }

    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 404,
      code: "RESOURCE_NOT_FOUND",
      message: "库存不存在",
    });
  } catch (error) {
    console.error("经营系统读取库存详情失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取库存详情失败",
    });
  }
}
