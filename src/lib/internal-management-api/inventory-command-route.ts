import { NextRequest } from "next/server";
import {
  executeInventoryCommand,
  InventoryCommandError,
  parseInventoryCommandInput,
  type InventoryCommandType,
} from "@/lib/internal-management-api/inventory-commands";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export async function handleInventoryCommandRoute(
  req: NextRequest,
  commandType: InventoryCommandType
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
    const input = parseInventoryCommandInput(commandType, body);
    const result = await executeInventoryCommand({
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
    if (error instanceof InventoryCommandError) {
      return internalManagementFailure({
        requestId: verification.identity.requestId,
        status: error.status,
        code: error.code,
        message: error.message,
      });
    }
    console.error("经营系统库存命令接口失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "库存命令执行失败",
    });
  }
}
