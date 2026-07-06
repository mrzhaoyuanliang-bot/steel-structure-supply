import { NextRequest } from "next/server";
import {
  executeLoadingOrderCommand,
  LoadingOrderCommandError,
  parseLoadingOrderCommandInput,
  type LoadingOrderCommandType,
} from "@/lib/internal-management-api/loading-order-commands";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export async function handleLoadingOrderCommandRoute(
  req: NextRequest,
  commandType: LoadingOrderCommandType
) {
  const rawBody = await req.text();
  const verification = verifyInternalManagementRequest({
    method: req.method,
    path: req.nextUrl.pathname,
    query: req.nextUrl.searchParams,
    body: rawBody,
    headers: req.headers,
  });
  if (!("identity" in verification)) return internalManagementFailure(verification);

  const scope = await resolveInternalManagementUserScope(
    verification.identity,
    "favorites.hold_order"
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
    const body = JSON.parse(rawBody) as unknown;
    const input = parseLoadingOrderCommandInput(commandType, body);
    const result = await executeLoadingOrderCommand({
      commandType,
      identity: verification.identity,
      rawBody,
      input,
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
    if (error instanceof LoadingOrderCommandError) {
      return internalManagementFailure({
        requestId: verification.identity.requestId,
        status: error.status,
        code: error.code,
        message: error.message,
      });
    }
    console.error("经营系统装车命令接口失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "装车命令执行失败",
    });
  }
}
