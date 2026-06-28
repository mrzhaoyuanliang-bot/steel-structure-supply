import { NextRequest } from "next/server";
import {
  ContractCommandError,
  executeContractCommand,
  parseContractCommandInput,
  type ContractCommandType,
} from "@/lib/internal-management-api/contract-commands";
import { verifyInternalManagementRequest } from "@/lib/internal-management-api/auth";
import {
  internalManagementFailure,
  internalManagementSuccess,
} from "@/lib/internal-management-api/response";
import { resolveInternalManagementUserScope } from "@/lib/internal-management-api/scope";

export async function handleContractCommandRoute(
  req: NextRequest,
  commandType: ContractCommandType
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
    const body = JSON.parse(rawBody) as unknown;
    const input = parseContractCommandInput(commandType, body);
    const result = await executeContractCommand({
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
    if (error instanceof ContractCommandError) {
      return internalManagementFailure({
        requestId: verification.identity.requestId,
        status: error.status,
        code: error.code,
        message: error.message,
      });
    }
    console.error("经营系统合同命令接口失败:", error);
    return internalManagementFailure({
      requestId: verification.identity.requestId,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "合同命令执行失败",
    });
  }
}
