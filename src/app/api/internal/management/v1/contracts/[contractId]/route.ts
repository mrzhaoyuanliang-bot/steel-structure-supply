import { NextRequest } from "next/server";
import { getContractDetailById, getContractOwnerUserId } from "@/lib/contracts";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import { serializeInternalContractDetail } from "@/lib/internal-management-api/contracts";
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

  if (!("identity" in verification)) {
    return internalManagementFailure(verification);
  }

  const scope = await resolveInternalManagementUserScope(
    verification.identity,
    "customer_quote_list"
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
        message: "合同不存在",
      });
    }

    const detail = await getContractDetailById(ownerUserId, contractId);
    if (!detail) {
      return internalManagementFailure({
        requestId: verification.identity.requestId,
        status: 404,
        code: "RESOURCE_NOT_FOUND",
        message: "合同不存在",
      });
    }

    return internalManagementSuccess(
      verification.identity.requestId,
      serializeInternalContractDetail(ownerUserId, detail)
    );
  } catch (error) {
    console.error("经营系统读取合同详情失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取合同详情失败",
    });
  }
}
