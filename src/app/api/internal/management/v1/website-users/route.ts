import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";
import { serializeWebsiteUserCandidate } from "@/lib/internal-management-api/website-users";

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
    const users = await prisma.user.findMany({
      where: { id: { in: scope.userIds } },
      select: {
        id: true,
        phone: true,
        permissions: {
          where: {
            featureKey: { in: ["sales.documents", "customer_quote_list"] },
          },
          select: {
            featureKey: true,
            enabled: true,
          },
        },
      },
      orderBy: [{ id: "asc" }],
    });

    return internalManagementSuccess(verification.identity.requestId, {
      items: users.map(serializeWebsiteUserCandidate),
      total: users.length,
    });
  } catch (error) {
    console.error("经营系统读取网站业务员候选失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取网站业务员候选失败",
    });
  }
}
