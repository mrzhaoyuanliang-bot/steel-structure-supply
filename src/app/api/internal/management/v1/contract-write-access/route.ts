import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import { serializeContractWriteAccess } from "@/lib/internal-management-api/contract-write-access";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const verification = verifyInternalManagementRequest({
    method: req.method,
    path: req.nextUrl.pathname,
    query: req.nextUrl.searchParams,
    headers: req.headers,
  });
  if (!("identity" in verification)) return internalManagementFailure(verification);

  if (verification.identity.dataScope !== "self" && verification.identity.dataScope !== "all") {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 403,
      code: "FORBIDDEN_SCOPE",
      message: "合同写入所有者只支持读取当前映射账号",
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

  const requestedWebsiteUserId = Number(
    req.nextUrl.searchParams.get("websiteUserId") || verification.identity.websiteUserId
  );
  const websiteUserId =
    verification.identity.dataScope === "all"
      ? requestedWebsiteUserId
      : verification.identity.websiteUserId;
  if (
    !Number.isInteger(websiteUserId) ||
    websiteUserId <= 0 ||
    !scope.userIds.includes(websiteUserId)
  ) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 403,
      code: "FORBIDDEN_SCOPE",
      message: "无权读取该网站账号的写入所有者",
    });
  }

  try {
    const control = await prisma.contractWriteControl.findUnique({
      where: { websiteUserId },
      select: {
        websiteUserId: true,
        writeOwner: true,
        version: true,
        reason: true,
        changedByEmployeeId: true,
        updatedAt: true,
      },
    });

    return internalManagementSuccess(
      verification.identity.requestId,
      serializeContractWriteAccess(websiteUserId, control)
    );
  } catch (error) {
    console.error("经营系统读取合同写入所有者失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取合同写入所有者失败",
    });
  }
}
