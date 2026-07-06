import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getHoldOrderDetailById } from "@/lib/hold-orders";
import {
  convertInventory,
  createInventoryFromHoldOrder,
  deleteInventory,
  getInventoryById,
  revertInventoryConversion,
  updateInventory,
} from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import {
  serializeInternalHoldOrderDetail,
  serializeInternalInventoryDetail,
} from "@/lib/internal-management-api/main-chain";
import type { InternalManagementRequestIdentity } from "@/lib/internal-management-api/auth";
import type {
  InventoryConvertPayload,
  InventoryDetail,
  InventoryUpdatePayload,
} from "@/types/inventory";

const decimalString = z.string().regex(/^\d+(?:\.\d+)?$/, "必须为非负十进制字符串");
const nullableDecimalString = decimalString.nullable().optional();

const commandBaseSchema = z.object({
  operationId: z.string().uuid().max(64),
  expectedVersion: z.number().int().nonnegative(),
  reason: z.string().trim().max(255).nullable().optional(),
});

const createFromHoldSchema = commandBaseSchema.extend({
  holdOrderId: z.number().int().positive(),
});

const updateSchema = commandBaseSchema
  .extend({
    inventoryId: z.number().int().positive(),
    currentSpec: z.string().trim().max(255).nullable().optional(),
    quantity: nullableDecimalString,
  })
  .refine((value) => value.currentSpec !== undefined || value.quantity !== undefined, {
    message: "请提供要更新的库存字段",
  });

const deleteSchema = commandBaseSchema.extend({
  inventoryId: z.number().int().positive(),
});

const convertSchema = commandBaseSchema.extend({
  inventoryId: z.number().int().positive(),
  targetSpec: z.string().trim().min(1).max(255),
  convertQuantity: decimalString,
  lossQuantity: nullableDecimalString,
});

const revertConversionSchema = commandBaseSchema.extend({
  inventoryId: z.number().int().positive(),
  conversionId: z.number().int().positive(),
});

export type InventoryCommandType =
  | "CREATE_FROM_HOLD"
  | "UPDATE"
  | "DELETE"
  | "CONVERT"
  | "REVERT_CONVERSION";

type CreateFromHoldInput = z.infer<typeof createFromHoldSchema>;
type UpdateInput = z.infer<typeof updateSchema>;
type DeleteInput = z.infer<typeof deleteSchema>;
type ConvertInput = z.infer<typeof convertSchema>;
type RevertConversionInput = z.infer<typeof revertConversionSchema>;
type CommandInput =
  | CreateFromHoldInput
  | UpdateInput
  | DeleteInput
  | ConvertInput
  | RevertConversionInput;

export type InventoryCommandResult = {
  inventoryCommandType: InventoryCommandType;
  inventoryId: number;
  inventoryIds: number[];
  contractId: number | null;
  holdOrderId: number | null;
  status: "ACTIVE" | "DELETED";
  writeControlVersion: number;
  inventory: ReturnType<typeof serializeInternalInventoryDetail> | null;
};

export class InventoryCommandError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 500,
    public readonly code:
      | "INVALID_REQUEST"
      | "IDEMPOTENCY_CONFLICT"
      | "VERSION_CONFLICT"
      | "INVALID_INVENTORY_STATE"
      | "WRITE_OWNER_MISMATCH"
      | "INVENTORY_NOT_FOUND"
      | "HOLD_ORDER_NOT_FOUND"
      | "INTERNAL_ERROR",
    message: string
  ) {
    super(message);
    this.name = "InventoryCommandError";
  }
}

function jsonValue(value: unknown) {
  return value as Prisma.InputJsonValue;
}

function optionalNumber(value: string | null | undefined) {
  return value == null || value === "" ? null : Number(value);
}

function hashBody(body: string) {
  return createHash("sha256").update(body).digest("hex");
}

function commandTypeForTable(commandType: InventoryCommandType) {
  void commandType;
  return "UPDATE_DRAFT";
}

function parseCommandResult(value: Prisma.JsonValue | null): InventoryCommandResult | null {
  if (!value || Array.isArray(value) || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  const inventoryCommandType = result.inventoryCommandType;
  const inventoryId = Number(result.inventoryId);
  const inventoryIds = Array.isArray(result.inventoryIds)
    ? result.inventoryIds.map((item) => Number(item)).filter((item) => Number.isInteger(item))
    : [];
  const contractId = result.contractId == null ? null : Number(result.contractId);
  const holdOrderId = result.holdOrderId == null ? null : Number(result.holdOrderId);
  const writeControlVersion = Number(result.writeControlVersion);
  const status = result.status;

  if (
    inventoryCommandType !== "CREATE_FROM_HOLD" &&
    inventoryCommandType !== "UPDATE" &&
    inventoryCommandType !== "DELETE" &&
    inventoryCommandType !== "CONVERT" &&
    inventoryCommandType !== "REVERT_CONVERSION"
  ) {
    return null;
  }
  if (
    !Number.isInteger(inventoryId) ||
    inventoryId <= 0 ||
    inventoryIds.some((item) => !Number.isInteger(item) || item <= 0) ||
    (contractId != null && (!Number.isInteger(contractId) || contractId <= 0)) ||
    (holdOrderId != null && (!Number.isInteger(holdOrderId) || holdOrderId <= 0)) ||
    !Number.isInteger(writeControlVersion) ||
    writeControlVersion < 0 ||
    (status !== "ACTIVE" && status !== "DELETED")
  ) {
    return null;
  }

  return {
    inventoryCommandType,
    inventoryId,
    inventoryIds,
    contractId,
    holdOrderId,
    status,
    writeControlVersion,
    inventory: (result.inventory as InventoryCommandResult["inventory"]) || null,
  };
}

async function readExistingCommand(operationId: string, requestHash: string) {
  const existing = await prisma.contractCommand.findUnique({
    where: { operationId },
    select: { requestHash: true, status: true, responseJson: true },
  });
  if (!existing) return null;
  if (existing.requestHash !== requestHash) {
    throw new InventoryCommandError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "相同 operationId 对应的请求内容不同"
    );
  }
  const result = parseCommandResult(existing.responseJson);
  if (existing.status === "SUCCEEDED" && result) return result;
  throw new InventoryCommandError(409, "IDEMPOTENCY_CONFLICT", "库存命令正在处理或未成功完成");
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
    throw new InventoryCommandError(409, "VERSION_CONFLICT", "写入所有者状态已变化，请刷新后重试");
  }
  if (owner !== "MANAGEMENT") {
    throw new InventoryCommandError(
      403,
      "WRITE_OWNER_MISMATCH",
      owner === "FROZEN" ? "当前账号合同写入已冻结" : "当前账号合同仍由网站维护"
    );
  }
  return { version };
}

function serializeResult(
  commandType: InventoryCommandType,
  inventory: InventoryDetail,
  inventoryIds: number[],
  writeControlVersion: number
): InventoryCommandResult {
  return {
    inventoryCommandType: commandType,
    inventoryId: inventory.id,
    inventoryIds: inventoryIds.length ? inventoryIds : [inventory.id],
    contractId: inventory.contractId,
    holdOrderId: inventory.holdOrderId,
    status: "ACTIVE",
    writeControlVersion,
    inventory: serializeInternalInventoryDetail(inventory),
  };
}

function serializeDeletedResult(input: {
  commandType: InventoryCommandType;
  inventoryId: number;
  contractId: number | null;
  holdOrderId: number | null;
  writeControlVersion: number;
}): InventoryCommandResult {
  return {
    inventoryCommandType: input.commandType,
    inventoryId: input.inventoryId,
    inventoryIds: [input.inventoryId],
    contractId: input.contractId,
    holdOrderId: input.holdOrderId,
    status: "DELETED",
    writeControlVersion: input.writeControlVersion,
    inventory: null,
  };
}

function snapshot(inventory: InventoryDetail | null) {
  return inventory ? serializeInternalInventoryDetail(inventory) : null;
}

function toUpdatePayload(input: UpdateInput): InventoryUpdatePayload {
  return {
    currentSpec: input.currentSpec,
    quantity: optionalNumber(input.quantity),
  };
}

function toConvertPayload(input: ConvertInput): InventoryConvertPayload {
  return {
    inventoryId: input.inventoryId,
    targetSpec: input.targetSpec,
    convertQuantity: Number(input.convertQuantity),
    lossQuantity: optionalNumber(input.lossQuantity),
  };
}

async function writeAudit(params: {
  tx: Prisma.TransactionClient;
  commandId: bigint;
  commandType: InventoryCommandType;
  identity: InternalManagementRequestIdentity;
  writeControlVersion: number;
  before: InventoryDetail | null;
  after: InventoryDetail | null;
  beforeExtra?: unknown;
  afterExtra?: unknown;
  result: InventoryCommandResult;
}) {
  const reference = params.after || params.before;
  await params.tx.contractChangeAudit.create({
    data: {
      contractOrderId: params.result.contractId,
      contractNo:
        reference?.contractNoSnapshot ||
        (params.result.contractId
          ? `CONTRACT-${params.result.contractId}`
          : `INVENTORY-${params.result.inventoryId}`),
      websiteUserId: params.identity.websiteUserId,
      commandId: params.commandId,
      commandType: commandTypeForTable(params.commandType),
      contractVersion: params.writeControlVersion,
      employeeId: params.identity.employeeId,
      beforeJson: jsonValue({
        inventory: snapshot(params.before),
        extra: params.beforeExtra ?? null,
      }),
      afterJson: jsonValue({
        inventory: snapshot(params.after),
        extra: params.afterExtra ?? null,
      }),
      changedFieldsJson: jsonValue([`inventory.${params.commandType}`]),
    },
  });
}

function mapBusinessError(error: unknown): InventoryCommandError {
  if (error instanceof InventoryCommandError) return error;
  const message = error instanceof Error ? error.message : String(error || "库存命令执行失败");
  if (message.includes("库存不存在")) {
    return new InventoryCommandError(404, "INVENTORY_NOT_FOUND", message);
  }
  if (message.includes("留货单不存在")) {
    return new InventoryCommandError(404, "HOLD_ORDER_NOT_FOUND", message);
  }
  return new InventoryCommandError(409, "INVALID_INVENTORY_STATE", message);
}

export function parseInventoryCommandInput(commandType: InventoryCommandType, value: unknown) {
  const schema =
    commandType === "CREATE_FROM_HOLD"
      ? createFromHoldSchema
      : commandType === "UPDATE"
        ? updateSchema
        : commandType === "DELETE"
          ? deleteSchema
          : commandType === "CONVERT"
            ? convertSchema
            : revertConversionSchema;
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new InventoryCommandError(
      400,
      "INVALID_REQUEST",
      result.error.issues[0]?.message || "请求参数无效"
    );
  }
  return result.data as CommandInput;
}

export async function executeInventoryCommand(params: {
  commandType: InventoryCommandType;
  identity: InternalManagementRequestIdentity;
  rawBody: string;
  input: CommandInput;
}) {
  if (
    params.identity.dataScope !== "self" ||
    !Number.isInteger(params.identity.websiteUserId) ||
    params.identity.websiteUserId <= 0
  ) {
    throw new InventoryCommandError(403, "WRITE_OWNER_MISMATCH", "库存命令只支持当前映射账号");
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
      const command = await tx.contractCommand.create({
        data: {
          operationId: params.input.operationId,
          requestId: params.identity.requestId,
          commandType: commandTypeForTable(params.commandType),
          requestHash,
          status: "PROCESSING",
          websiteUserId: params.identity.websiteUserId,
          employeeId: params.identity.employeeId,
          contractOrderId:
            "inventoryId" in params.input
              ? ((
                  await getInventoryById(
                    params.identity.websiteUserId,
                    params.input.inventoryId,
                    tx
                  )
                )?.contractId ?? undefined)
              : undefined,
          expectedVersion: params.input.expectedVersion,
        },
      });

      const userId = params.identity.websiteUserId;
      let before: InventoryDetail | null = null;
      let after: InventoryDetail | null = null;
      let beforeExtra: unknown = null;
      let afterExtra: unknown = null;
      let result: InventoryCommandResult;
      const options = { executor: tx };

      if (params.commandType === "CREATE_FROM_HOLD") {
        const input = params.input as CreateFromHoldInput;
        const holdOrder = await getHoldOrderDetailById(userId, input.holdOrderId, tx);
        if (!holdOrder) {
          throw new InventoryCommandError(404, "HOLD_ORDER_NOT_FOUND", "留货单不存在");
        }
        if (holdOrder.status === "VOID") {
          throw new InventoryCommandError(
            409,
            "INVALID_INVENTORY_STATE",
            "已作废的留货单不能建立库存"
          );
        }
        beforeExtra = { holdOrder: serializeInternalHoldOrderDetail(holdOrder) };
        const created = await createInventoryFromHoldOrder(userId, input.holdOrderId, options);
        after = await getInventoryById(userId, created.inventory.id, tx);
        if (!after) {
          throw new InventoryCommandError(500, "INTERNAL_ERROR", "库存建立失败");
        }
        const inventoryDetails = (
          await Promise.all(created.inventoryIds.map((id) => getInventoryById(userId, id, tx)))
        ).filter((item): item is InventoryDetail => Boolean(item));
        afterExtra = {
          holdOrder: serializeInternalHoldOrderDetail(holdOrder),
          inventoryIds: created.inventoryIds,
          createdCount: created.createdCount,
          reused: created.reused,
          inventories: inventoryDetails.map(serializeInternalInventoryDetail),
        };
        result = serializeResult(
          params.commandType,
          after,
          created.inventoryIds,
          writeControl.version
        );
      } else if (params.commandType === "UPDATE") {
        const input = params.input as UpdateInput;
        before = await getInventoryById(userId, input.inventoryId, tx);
        after = await updateInventory(userId, input.inventoryId, toUpdatePayload(input), options);
        if (!after) {
          throw new InventoryCommandError(500, "INTERNAL_ERROR", "库存更新失败");
        }
        result = serializeResult(params.commandType, after, [after.id], writeControl.version);
      } else if (params.commandType === "DELETE") {
        const input = params.input as DeleteInput;
        before = await getInventoryById(userId, input.inventoryId, tx);
        await deleteInventory(userId, input.inventoryId, options);
        result = serializeDeletedResult({
          commandType: params.commandType,
          inventoryId: input.inventoryId,
          contractId: before?.contractId ?? null,
          holdOrderId: before?.holdOrderId ?? null,
          writeControlVersion: writeControl.version,
        });
      } else if (params.commandType === "CONVERT") {
        const input = params.input as ConvertInput;
        before = await getInventoryById(userId, input.inventoryId, tx);
        after = await convertInventory(userId, toConvertPayload(input), options);
        if (!after) {
          throw new InventoryCommandError(500, "INTERNAL_ERROR", "型号转换失败");
        }
        result = serializeResult(
          params.commandType,
          after,
          [input.inventoryId, after.id],
          writeControl.version
        );
      } else {
        const input = params.input as RevertConversionInput;
        before = await getInventoryById(userId, input.inventoryId, tx);
        after = await revertInventoryConversion(
          userId,
          input.inventoryId,
          input.conversionId,
          options
        );
        if (!after) {
          throw new InventoryCommandError(500, "INTERNAL_ERROR", "撤销规格转换失败");
        }
        result = serializeResult(params.commandType, after, [after.id], writeControl.version);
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
    if (error instanceof InventoryCommandError) throw error;
    const racedResult = await readExistingCommand(params.input.operationId, requestHash);
    if (racedResult) return racedResult;
    throw mapBusinessError(error);
  }
}
