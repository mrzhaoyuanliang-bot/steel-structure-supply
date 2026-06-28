import { NextRequest } from "next/server";
import { listContractsForInternal } from "@/lib/contracts";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import { serializeInternalContractListItem } from "@/lib/internal-management-api/contracts";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function positiveInt(value: string | null, fallback: number) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

export async function GET(req: NextRequest) {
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

  const page = positiveInt(req.nextUrl.searchParams.get("page"), 1);
  const pageSize = Math.min(100, positiveInt(req.nextUrl.searchParams.get("pageSize"), 20));
  const keyword = req.nextUrl.searchParams.get("keyword");
  const status = req.nextUrl.searchParams.get("status");
  const sourceType = req.nextUrl.searchParams.get("sourceType");
  const updatedAfterText = req.nextUrl.searchParams.get("updatedAfter");
  const updatedAfter = updatedAfterText ? new Date(updatedAfterText) : null;

  if (updatedAfterText && (!updatedAfter || Number.isNaN(updatedAfter.getTime()))) {
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 400,
      code: "INVALID_REQUEST",
      message: "updatedAfter 时间格式无效",
    });
  }

  try {
    const result = await listContractsForInternal(scope.userIds, {
      page,
      pageSize,
      keyword,
      status,
      sourceType,
      updatedAfter,
    });

    return internalManagementSuccess(verification.identity.requestId, {
      items: result.items.map(serializeInternalContractListItem),
      pagination: {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: Math.ceil(result.total / result.pageSize),
      },
    });
  } catch (error) {
    console.error("经营系统读取合同列表失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "获取合同列表失败",
    });
  }
}
