import { NextRequest } from "next/server";
import { getHoldOrderDetailById } from "@/lib/hold-orders";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import { serializeInternalHoldOrderDetail } from "@/lib/internal-management-api/main-chain";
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
  const holdOrderId = parseId(rawId);
  if (!holdOrderId) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 400,
      code: "INVALID_REQUEST",
      message: "留货单编号无效",
    });
  }

  try {
    for (const userId of scope.userIds) {
      const order = await getHoldOrderDetailById(userId, holdOrderId);
      if (order) {
        return internalManagementSuccess(
          verification.identity.requestId,
          serializeInternalHoldOrderDetail(order)
        );
      }
    }

    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 404,
      code: "RESOURCE_NOT_FOUND",
      message: "留货单不存在",
    });
  } catch (error) {
    console.error("经营系统读取留货单详情失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取留货单详情失败",
    });
  }
}
