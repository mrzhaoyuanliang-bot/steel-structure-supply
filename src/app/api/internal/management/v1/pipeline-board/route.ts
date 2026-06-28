import { NextRequest } from "next/server";
import { getPipelineBoardData } from "@/lib/pipeline-flow";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import { serializeInternalPipelineBoard } from "@/lib/internal-management-api/pipeline";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseLimit(value: string | null) {
  const number = Number(value || 160);
  if (!Number.isInteger(number) || number <= 0) return null;
  return Math.min(number, 200);
}

export async function GET(req: NextRequest) {
  const verification = verifyInternalManagementRequest({
    method: req.method,
    path: req.nextUrl.pathname,
    query: req.nextUrl.searchParams,
    headers: req.headers,
  });
  if (!("identity" in verification)) return internalManagementFailure(verification);

  const limit = parseLimit(req.nextUrl.searchParams.get("limit"));
  const includeCompleted = req.nextUrl.searchParams.get("includeCompleted") !== "false";
  if (!limit) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 400,
      code: "INVALID_REQUEST",
      message: "limit 参数无效",
    });
  }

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

  try {
    const data = await getPipelineBoardData(scope.userIds);
    const serialized = serializeInternalPipelineBoard(data);
    return internalManagementSuccess(
      verification.identity.requestId,
      {
        ...serialized,
        waitingReceivableOrders: serialized.waitingReceivableOrders.slice(0, limit),
        inProgressOrders: serialized.inProgressOrders.slice(0, limit),
        completedOrders: includeCompleted ? serialized.completedOrders.slice(0, limit) : [],
        contractList: serialized.contractList.slice(0, limit),
      }
    );
  } catch (error) {
    console.error("经营系统读取交易看板失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取交易看板失败",
    });
  }
}
