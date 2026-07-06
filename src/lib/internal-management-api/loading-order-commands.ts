import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  createLoadingOrderFromInventoryIds,
  deleteLoadingOrder,
  getLoadingOrderDetailById,
  updateLoadingOrder,
} from "@/lib/loading-orders";
import { getInventoryById } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import {
  serializeInternalInventoryDetail,
  serializeInternalLoadingOrderDetail,
} from "@/lib/internal-management-api/main-chain";
import type { InternalManagementRequestIdentity } from "@/lib/internal-management-api/auth";
import type { InventoryDetail } from "@/types/inventory";
import type { LoadingOrderDetail, LoadingOrderUpdatePayload } from "@/types/loading-order";
import { NEED_SUPPLEMENT_HOLD_CODE } from "@/types/loading-order";

const decimalString = z
  .union([z.number().nonnegative(), z.string().regex(/^\d+(?:\.\d+)?$/, "必须为非负十进制数")])
  .transform((value) => Number(value));
const nullableDecimal = decimalString.nullable().optional();

const commandBaseSchema = z.object({
  operationId: z.string().uuid().max(64),
  expectedVersion: z.number().int().nonnegative(),
  reason: z.string().trim().max(255).nullable().optional(),
});

const createFromInventorySchema = commandBaseSchema.extend({
  inventoryIds: z.array(z.number().int().positive()).min(1).max(100),
});

const updateItemSchema = z.object({
  id: z.number().int().positive(),
  quantityTon: nullableDecimal,
  quantityCase: nullableDecimal,
  quantityPiece: z.number().int().positive().nullable().optional(),
  packCountPerUnit: z.string().trim().max(50).nullable().optional(),
  lineWeightTon: nullableDecimal,
});

const updateSchema = commandBaseSchema
  .extend({
    loadingOrderId: z.number().int().positive(),
    companyName: z.string().trim().max(100).nullable().optional(),
    pickupPerson: z.string().trim().max(50).nullable().optional(),
    truckPlate: z.string().trim().max(50).nullable().optional(),
    remark: z.string().trim().max(255).nullable().optional(),
    items: z.array(updateItemSchema).min(1).max(500).optional(),
  })
  .refine(
    (value) =>
      value.companyName !== undefined ||
      value.pickupPerson !== undefined ||
      value.truckPlate !== undefined ||
      value.remark !== undefined ||
      value.items !== undefined,
    { message: "请提供要更新的装车字段" }
  );

const deleteSchema = commandBaseSchema.extend({
  loadingOrderId: z.number().int().positive(),
});

export type LoadingOrderCommandType = "CREATE_FROM_INVENTORY" | "UPDATE" | "DELETE";

type CreateFromInventoryInput = z.infer<typeof createFromInventorySchema>;
type UpdateInput = z.infer<typeof updateSchema>;
type DeleteInput = z.infer<typeof deleteSchema>;
type CommandInput = CreateFromInventoryInput | UpdateInput | DeleteInput;

export type LoadingOrderCommandResult = {
  loadingOrderCommandType: LoadingOrderCommandType;
  loadingOrderId: number;
  contractId: number | null;
  holdOrderId: number | null;
  status: "ACTIVE" | "DELETED";
  writeControlVersion: number;
  loadingOrder: ReturnType<typeof serializeInternalLoadingOrderDetail> | null;
};

export class LoadingOrderCommandError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 500,
    public readonly code:
      | "INVALID_REQUEST"
      | "IDEMPOTENCY_CONFLICT"
      | "VERSION_CONFLICT"
      | "INVALID_LOADING_ORDER_STATE"
      | "WRITE_OWNER_MISMATCH"
      | "INVENTORY_NOT_FOUND"
      | "LOADING_ORDER_NOT_FOUND"
      | "NEED_SUPPLEMENT_HOLD"
      | "INTERNAL_ERROR",
    message: string,
    public readonly details: unknown = null
  ) {
    super(message);
    this.name = "LoadingOrderCommandError";
  }
}

function jsonValue(value: unknown) {
  return value as Prisma.InputJsonValue;
}

function hashBody(body: string) {
  return createHash("sha256").update(body).digest("hex");
}

function commandTypeForTable(commandType: LoadingOrderCommandType) {
  void commandType;
  return "UPDATE_DRAFT";
}

function parseCommandResult(value: Prisma.JsonValue | null): LoadingOrderCommandResult | null {
  if (!value || Array.isArray(value) || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  const loadingOrderCommandType = result.loadingOrderCommandType;
  const loadingOrderId = Number(result.loadingOrderId);
  const contractId = result.contractId == null ? null : Number(result.contractId);
  const holdOrderId = result.holdOrderId == null ? null : Number(result.holdOrderId);
  const writeControlVersion = Number(result.writeControlVersion);
  const status = result.status;

  if (
    loadingOrderCommandType !== "CREATE_FROM_INVENTORY" &&
    loadingOrderCommandType !== "UPDATE" &&
    loadingOrderCommandType !== "DELETE"
  ) {
    return null;
  }
  if (
    !Number.isInteger(loadingOrderId) ||
    loadingOrderId <= 0 ||
    (contractId != null && (!Number.isInteger(contractId) || contractId <= 0)) ||
    (holdOrderId != null && (!Number.isInteger(holdOrderId) || holdOrderId <= 0)) ||
    !Number.isInteger(writeControlVersion) ||
    writeControlVersion < 0 ||
    (status !== "ACTIVE" && status !== "DELETED")
  ) {
    return null;
  }

  return {
    loadingOrderCommandType,
    loadingOrderId,
    contractId,
    holdOrderId,
    status,
    writeControlVersion,
    loadingOrder: (result.loadingOrder as LoadingOrderCommandResult["loadingOrder"]) || null,
  };
}

async function readExistingCommand(operationId: string, requestHash: string) {
  const existing = await prisma.contractCommand.findUnique({
    where: { operationId },
    select: { requestHash: true, status: true, responseJson: true },
  });
  if (!existing) return null;
  if (existing.requestHash !== requestHash) {
    throw new LoadingOrderCommandError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "相同 operationId 对应的请求内容不同"
    );
  }
  const result = parseCommandResult(existing.responseJson);
  if (existing.status === "SUCCEEDED" && result) return result;
  throw new LoadingOrderCommandError(409, "IDEMPOTENCY_CONFLICT", "装车命令正在处理或未成功完成");
}

async function assertManagementWriteOwner(
  tx: Prisma.TransactionClient,
  websiteUserId: number,
  expectedVersion: number
) {
  const control = await tx.contractWriteControl.findUnique({
    where: { websiteUserId },
    select: { writeOwner: true, version: true },
  });
  const owner = control?.writeOwner || "WEBSITE";
  const version = Number(control?.version || 0);
  if (version !== expectedVersion) {
    throw new LoadingOrderCommandError(
      409,
      "VERSION_CONFLICT",
      "写入所有者状态已变化，请刷新后重试"
    );
  }
  if (owner !== "MANAGEMENT") {
    throw new LoadingOrderCommandError(
      403,
      "WRITE_OWNER_MISMATCH",
      owner === "FROZEN" ? "当前账号合同写入已冻结" : "当前账号合同仍由网站维护"
    );
  }
  return { version };
}

async function assertInventorySources(
  tx: Prisma.TransactionClient,
  userId: number,
  inventoryIds: number[]
) {
  const uniqueIds = Array.from(new Set(inventoryIds));
  if (!uniqueIds.length) {
    throw new LoadingOrderCommandError(400, "INVALID_REQUEST", "请先选择库存");
  }

  const inventories = (
    await Promise.all(uniqueIds.map((id) => getInventoryById(userId, id, tx)))
  ).filter((item): item is InventoryDetail => Boolean(item));
  if (inventories.length !== uniqueIds.length) {
    throw new LoadingOrderCommandError(404, "INVENTORY_NOT_FOUND", "部分库存不存在或无权访问");
  }

  const contractIds = Array.from(
    new Set(inventories.map((item) => Number(item.contractId || 0)).filter((id) => id > 0))
  );
  if (!contractIds.length) {
    throw new LoadingOrderCommandError(
      409,
      "INVALID_LOADING_ORDER_STATE",
      "库存未关联合同，不能从经营系统生成装车单"
    );
  }
  if (contractIds.length > 1) {
    throw new LoadingOrderCommandError(
      409,
      "INVALID_LOADING_ORDER_STATE",
      "总库存进入装车时，请按同一合同分批选择，不能跨合同混装"
    );
  }
  for (const inventory of inventories) {
    const available = Number(inventory.availableQuantity ?? inventory.quantity ?? 0);
    if (!Number.isFinite(available) || available <= 0) {
      throw new LoadingOrderCommandError(
        409,
        "INVALID_LOADING_ORDER_STATE",
        `库存 #${inventory.id} 当前无可装数量`
      );
    }
  }

  return { inventories, contractId: contractIds[0] };
}

function serializeResult(
  commandType: LoadingOrderCommandType,
  loadingOrder: LoadingOrderDetail,
  writeControlVersion: number
): LoadingOrderCommandResult {
  return {
    loadingOrderCommandType: commandType,
    loadingOrderId: loadingOrder.id,
    contractId: loadingOrder.contractOrderId,
    holdOrderId: loadingOrder.holdOrderId,
    status: "ACTIVE",
    writeControlVersion,
    loadingOrder: serializeInternalLoadingOrderDetail(loadingOrder),
  };
}

function serializeDeletedResult(input: {
  commandType: LoadingOrderCommandType;
  loadingOrderId: number;
  contractId: number | null;
  holdOrderId: number | null;
  writeControlVersion: number;
}): LoadingOrderCommandResult {
  return {
    loadingOrderCommandType: input.commandType,
    loadingOrderId: input.loadingOrderId,
    contractId: input.contractId,
    holdOrderId: input.holdOrderId,
    status: "DELETED",
    writeControlVersion: input.writeControlVersion,
    loadingOrder: null,
  };
}

function snapshot(order: LoadingOrderDetail | null) {
  return order ? serializeInternalLoadingOrderDetail(order) : null;
}

function toUpdatePayload(input: UpdateInput): LoadingOrderUpdatePayload {
  return {
    companyName: input.companyName,
    pickupPerson: input.pickupPerson,
    truckPlate: input.truckPlate,
    remark: input.remark,
    items: input.items,
  };
}

async function writeAudit(params: {
  tx: Prisma.TransactionClient;
  commandId: bigint;
  commandType: LoadingOrderCommandType;
  identity: InternalManagementRequestIdentity;
  writeControlVersion: number;
  before: LoadingOrderDetail | null;
  after: LoadingOrderDetail | null;
  beforeExtra?: unknown;
  afterExtra?: unknown;
  result: LoadingOrderCommandResult;
}) {
  const reference = params.after || params.before;
  await params.tx.contractChangeAudit.create({
    data: {
      contractOrderId: params.result.contractId,
      contractNo:
        reference?.contractNoSnapshot ||
        (params.result.contractId
          ? `CONTRACT-${params.result.contractId}`
          : `LOADING-${params.result.loadingOrderId}`),
      websiteUserId: params.identity.websiteUserId,
      commandId: params.commandId,
      commandType: commandTypeForTable(params.commandType),
      contractVersion: params.writeControlVersion,
      employeeId: params.identity.employeeId,
      beforeJson: jsonValue({
        loadingOrder: snapshot(params.before),
        extra: params.beforeExtra ?? null,
      }),
      afterJson: jsonValue({
        loadingOrder: snapshot(params.after),
        extra: params.afterExtra ?? null,
      }),
      changedFieldsJson: jsonValue([`loadingOrder.${params.commandType}`]),
    },
  });
}

function mapBusinessError(error: unknown): LoadingOrderCommandError {
  if (error instanceof LoadingOrderCommandError) return error;
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: string }).code === NEED_SUPPLEMENT_HOLD_CODE
  ) {
    const detail = error as { message?: string; data?: unknown };
    return new LoadingOrderCommandError(
      409,
      "NEED_SUPPLEMENT_HOLD",
      detail.message || "装车数量超过留货占用，请先补差留货",
      detail.data || null
    );
  }
  const message = error instanceof Error ? error.message : String(error || "装车命令执行失败");
  if (message.includes("库存不存在") || message.includes("部分库存不存在")) {
    return new LoadingOrderCommandError(404, "INVENTORY_NOT_FOUND", message);
  }
  if (message.includes("装车单不存在")) {
    return new LoadingOrderCommandError(404, "LOADING_ORDER_NOT_FOUND", message);
  }
  return new LoadingOrderCommandError(409, "INVALID_LOADING_ORDER_STATE", message);
}

export function parseLoadingOrderCommandInput(
  commandType: LoadingOrderCommandType,
  value: unknown
) {
  const schema =
    commandType === "CREATE_FROM_INVENTORY"
      ? createFromInventorySchema
      : commandType === "UPDATE"
        ? updateSchema
        : deleteSchema;
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new LoadingOrderCommandError(
      400,
      "INVALID_REQUEST",
      result.error.issues[0]?.message || "请求参数无效"
    );
  }
  return result.data as CommandInput;
}

export async function executeLoadingOrderCommand(params: {
  commandType: LoadingOrderCommandType;
  identity: InternalManagementRequestIdentity;
  rawBody: string;
  input: CommandInput;
}) {
  if (
    params.identity.dataScope !== "self" ||
    !Number.isInteger(params.identity.websiteUserId) ||
    params.identity.websiteUserId <= 0
  ) {
    throw new LoadingOrderCommandError(403, "WRITE_OWNER_MISMATCH", "装车命令只支持当前映射账号");
  }

  const requestHash = hashBody(params.rawBody);
  const existingResult = await readExistingCommand(params.input.operationId, requestHash);
  if (existingResult) return existingResult;

  try {
    return await prisma.$transaction(async (tx) => {
      const writeControl = await assertManagementWriteOwner(
        tx,
        params.identity.websiteUserId,
        params.input.expectedVersion
      );
      const userId = params.identity.websiteUserId;
      let commandContractId: number | undefined;
      let before: LoadingOrderDetail | null = null;
      let after: LoadingOrderDetail | null = null;
      let beforeExtra: unknown = null;
      let afterExtra: unknown = null;

      if (params.commandType === "CREATE_FROM_INVENTORY") {
        const input = params.input as CreateFromInventoryInput;
        const sources = await assertInventorySources(tx, userId, input.inventoryIds);
        commandContractId = sources.contractId;
        beforeExtra = {
          inventories: sources.inventories.map(serializeInternalInventoryDetail),
        };
      } else {
        const input = params.input as UpdateInput | DeleteInput;
        before = await getLoadingOrderDetailById(userId, input.loadingOrderId, tx);
        if (!before) {
          throw new LoadingOrderCommandError(404, "LOADING_ORDER_NOT_FOUND", "装车单不存在");
        }
        commandContractId = before.contractOrderId ?? undefined;
      }

      const command = await tx.contractCommand.create({
        data: {
          operationId: params.input.operationId,
          requestId: params.identity.requestId,
          commandType: commandTypeForTable(params.commandType),
          requestHash,
          status: "PROCESSING",
          websiteUserId: userId,
          employeeId: params.identity.employeeId,
          contractOrderId: commandContractId,
          expectedVersion: params.input.expectedVersion,
        },
      });

      let result: LoadingOrderCommandResult;
      const options = { executor: tx };

      if (params.commandType === "CREATE_FROM_INVENTORY") {
        const input = params.input as CreateFromInventoryInput;
        after = await createLoadingOrderFromInventoryIds(userId, input.inventoryIds, options);
        if (!after) {
          throw new LoadingOrderCommandError(500, "INTERNAL_ERROR", "装车单创建失败");
        }
        afterExtra = {
          sourceInventoryIds: input.inventoryIds,
        };
        result = serializeResult(params.commandType, after, writeControl.version);
      } else if (params.commandType === "UPDATE") {
        const input = params.input as UpdateInput;
        after = await updateLoadingOrder(
          userId,
          input.loadingOrderId,
          toUpdatePayload(input),
          options
        );
        if (!after) {
          throw new LoadingOrderCommandError(500, "INTERNAL_ERROR", "装车单更新失败");
        }
        result = serializeResult(params.commandType, after, writeControl.version);
      } else {
        const input = params.input as DeleteInput;
        await deleteLoadingOrder(userId, input.loadingOrderId, options);
        result = serializeDeletedResult({
          commandType: params.commandType,
          loadingOrderId: input.loadingOrderId,
          contractId: before?.contractOrderId ?? null,
          holdOrderId: before?.holdOrderId ?? null,
          writeControlVersion: writeControl.version,
        });
      }

      await writeAudit({
        tx,
        commandId: command.id,
        commandType: params.commandType,
        identity: params.identity,
        writeControlVersion: writeControl.version,
        before,
        after,
        beforeExtra,
        afterExtra,
        result,
      });
      await tx.contractCommand.update({
        where: { id: command.id },
        data: {
          status: "SUCCEEDED",
          contractOrderId: result.contractId,
          resultVersion: result.writeControlVersion,
          responseJson: jsonValue(result),
          completedAt: new Date(),
        },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof LoadingOrderCommandError) throw error;
    const racedResult = await readExistingCommand(params.input.operationId, requestHash);
    if (racedResult) return racedResult;
    throw mapBusinessError(error);
  }
}
