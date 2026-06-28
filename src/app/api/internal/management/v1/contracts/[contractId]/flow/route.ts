import { NextRequest } from "next/server";
import { getContractOwnerUserId } from "@/lib/contracts";
import { resolvePipelineFlow } from "@/lib/pipeline-flow";
import { getContractProfitSummary } from "@/lib/profits";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import { serializeInternalPipelineFlow } from "@/lib/internal-management-api/pipeline";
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

export async function GET(req: NextRequest, context: { params: Promise<{ contractId: string }> }) {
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

  const { contractId: rawContractId } = await context.params;
  const contractId = Number(rawContractId);
  if (!Number.isInteger(contractId) || contractId <= 0) {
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
        message: "合同流程不存在",
      });
    }

    const flow = await resolvePipelineFlow({
      userId: ownerUserId,
      docType: "contract",
      docId: contractId,
    });
    if (!flow) {
      return internalManagementFailure({
        requestId: verification.identity.requestId,
        status: 404,
        code: "RESOURCE_NOT_FOUND",
        message: "合同流程不存在",
      });
    }

    const profit = await getContractProfitSummary(ownerUserId, contractId);

    return internalManagementSuccess(
      verification.identity.requestId,
      serializeInternalPipelineFlow(flow, {
        profitSummary: profit
          ? {
              netProfit: profit.result.netProfit,
              netProfitRate: profit.result.netProfitRate,
              statusLabel: profit.result.statusLabel,
            }
          : null,
      })
    );
  } catch (error) {
    console.error("经营系统读取合同流程失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取合同流程失败",
    });
  }
}
