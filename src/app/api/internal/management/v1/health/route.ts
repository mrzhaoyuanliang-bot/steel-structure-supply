import { NextRequest } from "next/server";
import { nowBusinessIsoString } from "@/lib/date";
import {
  verifyInternalManagementRequest,
  type InternalManagementRequestIdentity,
} from "@/lib/internal-management-api/auth";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isHealthIdentity(identity: InternalManagementRequestIdentity) {
  return (
    identity.employeeId === "system" &&
    identity.websiteUserId === 0 &&
    identity.dataScope === "system"
  );
}

export async function GET(req: NextRequest) {
  const verification = verifyInternalManagementRequest({
    method: req.method,
    path: req.nextUrl.pathname,
    query: req.nextUrl.searchParams,
    headers: req.headers,
  });

  if (!("identity" in verification)) {
    return internalManagementFailure({
      requestId: verification.requestId,
      status: verification.status,
      code: verification.code,
      message: verification.message,
    });
  }

  if (!isHealthIdentity(verification.identity)) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 403,
      code: "FORBIDDEN_SCOPE",
      message: "健康检查身份范围无效",
    });
  }

  try {
    await prisma.$queryRaw`SELECT 1`;

    return internalManagementSuccess(verification.identity.requestId, {
      service: "gangxintong-website",
      status: "healthy",
      database: "reachable",
      serverTime: nowBusinessIsoString(),
    });
  } catch (error) {
    console.error("经营系统内部健康检查失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 503,
      code: "SOURCE_UNAVAILABLE",
      message: "网站数据源暂不可用",
    });
  }
}
