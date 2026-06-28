import { NextRequest } from "next/server";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import {
  ContractWriteControlError,
  switchContractWriteOwner,
} from "@/lib/internal-management-api/contract-write-control";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const verification = verifyInternalManagementRequest({
    method: req.method,
    path: req.nextUrl.pathname,
    query: req.nextUrl.searchParams,
    body: rawBody,
    headers: req.headers,
  });
  if (!("identity" in verification)) return internalManagementFailure(verification);
  if (verification.identity.dataScope !== "all" || verification.identity.websiteUserId !== 0) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 403,
      code: "FORBIDDEN_SCOPE",
      message: "只有经营系统管理员范围可切换写入所有者",
    });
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

  try {
    const body = JSON.parse(rawBody) as {
      websiteUserId?: unknown;
      expectedVersion?: unknown;
      nextOwner?: unknown;
      reason?: unknown;
    };
    const websiteUserId = Number(body.websiteUserId);
    const expectedVersion = Number(body.expectedVersion);
    const nextOwner = String(body.nextOwner || "");
    const reason = String(body.reason || "").trim();
    if (
      !scope.userIds.includes(websiteUserId) ||
      !["WEBSITE", "MANAGEMENT", "FROZEN"].includes(nextOwner)
    ) {
      throw new ContractWriteControlError(400, "INVALID_REQUEST", "切换参数无效");
    }

    const result = await switchContractWriteOwner({
      websiteUserId,
      expectedVersion,
      nextOwner: nextOwner as "WEBSITE" | "MANAGEMENT" | "FROZEN",
      changedByEmployeeId: verification.identity.employeeId,
      reason,
    });
    return internalManagementSuccess(verification.identity.requestId, result);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return internalManagementFailure({
        requestId: verification.identity.requestId,
        status: 400,
        code: "INVALID_REQUEST",
        message: "请求体不是有效 JSON",
      });
    }
    if (error instanceof ContractWriteControlError) {
      return internalManagementFailure({
        requestId: verification.identity.requestId,
        status: error.status,
        code: error.code,
        message: error.message,
      });
    }
    console.error("切换合同写入所有者失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "切换合同写入所有者失败",
    });
  }
}
