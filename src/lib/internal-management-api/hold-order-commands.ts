import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  createHoldOrder,
  deleteHoldOrder,
  getHoldOrderDetailById,
  updateHoldOrder,
  voidHoldOrder,
} from "@/lib/hold-orders";
import { prisma } from "@/lib/prisma";
import { serializeInternalHoldOrderDetail } from "@/lib/internal-management-api/main-chain";
import type { InternalManagementRequestIdentity } from "@/lib/internal-management-api/auth";
import type {
  HoldOrderCreatePayload,
  HoldOrderDetail,
  HoldOrderUpdatePayload,
} from "@/types/hold-order";

const decimalString = z.string().regex(/^\d+(?:\.\d+)?$/, "必须为非负十进制字符串");
const nullableDecimalString = decimalString.nullable().optional();
const nullableShortText = z.string().trim().max(191).nullable().optional();
const nullableText = z.string().trim().max(500).nullable().optional();

const commandBaseSchema = z.object({
  operationId: z.string().uuid().max(64),
  expectedVersion: z.number().int().nonnegative(),
  reason: z.string().trim().max(255).nullable().optional(),
});

const createItemSchema = z.object({
  key: z.string().trim().min(1).max(255),
  productId: z.number().int().positive().nullable().optional(),
  productNameSnapshot: nullableShortText,
  productCategorySnapshot: nullableShortText,
  originalSpecSnapshot: z.string().trim().max(255).nullable().optional(),
  specSnapshot: z.string().trim().max(255).nullable().optional(),
  thicknessSnapshot: z.string().trim().max(100).nullable().optional(),
  warehouseSnapshot: z.string().trim().max(100).nullable().optional(),
  packCountPerUnit: z.string().trim().max(50).nullable().optional(),
  quantityTon: nullableDecimalString,
  quantityCase: nullableDecimalString,
  quantityPiece: z.number().int().positive().nullable().optional(),
  unitPriceWithTax: nullableDecimalString,
  unitPriceWithoutTax: nullableDecimalString,
});

const updateItemSchema = createItemSchema.extend({
  id: z.number().int().positive().nullable().optional(),
});

const createSchema = commandBaseSchema.extend({
  contractOrderId: z.number().int().positive(),
  listId: z.number().int().positive().nullable().optional(),
  sourceHoldOrderId: z.number().int().positive().nullable().optional(),
  isSupplement: z.boolean().optional(),
  factoryName: z.string().trim().min(1).max(100),
  supplierNameSnapshot: nullableShortText,
  remark: nullableText,
  items: z.array(createItemSchema).min(1).max(500),
});

const updateSchema = commandBaseSchema.extend({
  holdOrderId: z.number().int().positive(),
  contractOrderId: z.number().int().positive().nullable().optional(),
  factoryName: z.string().trim().min(1).max(100).optional(),
  supplierNameSnapshot: nullableShortText,
  remark: nullableText,
  items: z.array(updateItemSchema).min(1).max(500).optional(),
});

const voidSchema = commandBaseSchema.extend({
  holdOrderId: z.number().int().positive(),
  reason: z.string().trim().min(1).max(255),
});

const deleteSchema = commandBaseSchema.extend({
  holdOrderId: z.number().int().positive(),
});

export type HoldOrderCommandType = "CREATE" | "UPDATE" | "VOID" | "DELETE";
type CreateInput = z.infer<typeof createSchema>;
type UpdateInput = z.infer<typeof updateSchema>;
type VoidInput = z.infer<typeof voidSchema>;
type DeleteInput = z.infer<typeof deleteSchema>;
type CommandInput = CreateInput | UpdateInput | VoidInput | DeleteInput;

export type HoldOrderCommandResult = {
  holdOrderCommandType: HoldOrderCommandType;
  holdOrderId: number;
  contractOrderId: number | null;
  status: "ACTIVE" | "VOID" | "DELETED";
  writeControlVersion: number;
  holdOrder: ReturnType<typeof serializeInternalHoldOrderDetail> | null;
};

export class HoldOrderCommandError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 500,
    public readonly code:
      | "INVALID_REQUEST"
      | "IDEMPOTENCY_CONFLICT"
      | "VERSION_CONFLICT"
      | "INVALID_HOLD_ORDER_STATE"
      | "WRITE_OWNER_MISMATCH"
      | "HOLD_ORDER_NOT_FOUND"
      | "INTERNAL_ERROR",
    message: string
  ) {
    super(message);
    this.name = "HoldOrderCommandError";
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

function commandTypeForTable(commandType: HoldOrderCommandType) {
  void commandType;
  return "UPDATE_DRAFT";
}

function parseCommandResult(value: Prisma.JsonValue | null): HoldOrderCommandResult | null {
  if (!value || Array.isArray(value) || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  const holdOrderId = Number(result.holdOrderId);
  const contractOrderId = result.contractOrderId == null ? null : Number(result.contractOrderId);
  const writeControlVersion = Number(result.writeControlVersion);
  const holdOrderCommandType = result.holdOrderCommandType;
  const status = result.status;
  if (
    holdOrderCommandType !== "CREATE" &&
    holdOrderCommandType !== "UPDATE" &&
    holdOrderCommandType !== "VOID" &&
    holdOrderCommandType !== "DELETE"
  ) {
    return null;
  }
  if (
    !Number.isInteger(holdOrderId) ||
    holdOrderId <= 0 ||
    (contractOrderId != null && (!Number.isInteger(contractOrderId) || contractOrderId <= 0)) ||
    !Number.isInteger(writeControlVersion) ||
    writeControlVersion < 0 ||
    (status !== "ACTIVE" && status !== "VOID" && status !== "DELETED")
  ) {
    return null;
  }
  return {
    holdOrderCommandType,
    holdOrderId,
    contractOrderId,
    status,
    writeControlVersion,
    holdOrder: (result.holdOrder as HoldOrderCommandResult["holdOrder"]) || null,
  };
}

async function readExistingCommand(operationId: string, requestHash: string) {
  const existing = await prisma.contractCommand.findUnique({
    where: { operationId },
    select: { requestHash: true, status: true, responseJson: true },
  });
  if (!existing) return null;
  if (existing.requestHash !== requestHash) {
    throw new HoldOrderCommandError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "相同 operationId 对应的请求内容不同"
    );
  }
  const result = parseCommandResult(existing.responseJson);
  if (existing.status === "SUCCEEDED" && result) return result;
  throw new HoldOrderCommandError(409, "IDEMPOTENCY_CONFLICT", "留货命令正在处理或未成功完成");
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
    throw new HoldOrderCommandError(409, "VERSION_CONFLICT", "写入所有者状态已变化，请刷新后重试");
  }
  if (owner !== "MANAGEMENT") {
    throw new HoldOrderCommandError(
      403,
      "WRITE_OWNER_MISMATCH",
      owner === "FROZEN" ? "当前账号合同写入已冻结" : "当前账号合同仍由网站维护"
    );
  }
  return { version };
}

function serializeResult(
  commandType: HoldOrderCommandType,
  order: HoldOrderDetail,
  writeControlVersion: number
): HoldOrderCommandResult {
  return {
    holdOrderCommandType: commandType,
    holdOrderId: order.id,
    contractOrderId: order.contractOrderId,
    status: order.status,
    writeControlVersion,
    holdOrder: serializeInternalHoldOrderDetail(order),
  };
}

function serializeDeletedResult(input: {
  commandType: HoldOrderCommandType;
  holdOrderId: number;
  contractOrderId: number | null;
  writeControlVersion: number;
}): HoldOrderCommandResult {
  return {
    holdOrderCommandType: input.commandType,
    holdOrderId: input.holdOrderId,
    contractOrderId: input.contractOrderId,
    status: "DELETED",
    writeControlVersion: input.writeControlVersion,
    holdOrder: null,
  };
}

function snapshot(order: HoldOrderDetail | null) {
  return order ? serializeInternalHoldOrderDetail(order) : null;
}

function toCreatePayload(input: CreateInput): HoldOrderCreatePayload {
  return {
    listId: input.listId ?? null,
    contractOrderId: input.contractOrderId,
    sourceHoldOrderId: input.sourceHoldOrderId ?? null,
    isSupplement: input.isSupplement === true,
    factoryName: input.factoryName,
    supplierNameSnapshot: input.supplierNameSnapshot ?? null,
    remark: input.remark ?? null,
    items: input.items.map((item) => ({
      key: item.key,
      productId: item.productId ?? null,
      productNameSnapshot: item.productNameSnapshot ?? null,
      productCategorySnapshot: item.productCategorySnapshot ?? null,
      originalSpecSnapshot: item.originalSpecSnapshot ?? null,
      specSnapshot: item.specSnapshot ?? null,
      thicknessSnapshot: item.thicknessSnapshot ?? null,
      warehouseSnapshot: item.warehouseSnapshot ?? null,
      packCountPerUnit: item.packCountPerUnit ?? null,
      quantityTon: optionalNumber(item.quantityTon),
      quantityCase: optionalNumber(item.quantityCase),
      quantityPiece: item.quantityPiece ?? null,
      unitPriceWithTax: optionalNumber(item.unitPriceWithTax),
      unitPriceWithoutTax: optionalNumber(item.unitPriceWithoutTax),
    })),
  };
}

function toUpdatePayload(input: UpdateInput): HoldOrderUpdatePayload {
  return {
    contractOrderId: input.contractOrderId,
    factoryName: input.factoryName,
    supplierNameSnapshot: input.supplierNameSnapshot,
    remark: input.remark,
    items: input.items?.map((item) => ({
      id: item.id ?? null,
      key: item.key,
      productId: item.productId ?? null,
      productNameSnapshot: item.productNameSnapshot ?? null,
      productCategorySnapshot: item.productCategorySnapshot ?? null,
      originalSpecSnapshot: item.originalSpecSnapshot ?? null,
      specSnapshot: item.specSnapshot ?? null,
      thicknessSnapshot: item.thicknessSnapshot ?? null,
      warehouseSnapshot: item.warehouseSnapshot ?? null,
      packCountPerUnit: item.packCountPerUnit ?? null,
      quantityTon: optionalNumber(item.quantityTon),
      quantityCase: optionalNumber(item.quantityCase),
      quantityPiece: item.quantityPiece ?? null,
    })),
  };
}

async function writeAudit(params: {
  tx: Prisma.TransactionClient;
  commandId: bigint;
  commandType: HoldOrderCommandType;
  identity: InternalManagementRequestIdentity;
  writeControlVersion: number;
  before: HoldOrderDetail | null;
  after: HoldOrderDetail | null;
  deletedHoldOrderId?: number;
}) {
  const reference = params.after || params.before;
  await params.tx.contractChangeAudit.create({
    data: {
      contractOrderId: reference?.contractOrderId ?? null,
      contractNo:
        reference?.contractNoSnapshot || `HOLD-${reference?.id || params.deletedHoldOrderId}`,
      websiteUserId: params.identity.websiteUserId,
      commandId: params.commandId,
      commandType: commandTypeForTable(params.commandType),
      contractVersion: params.writeControlVersion,
      employeeId: params.identity.employeeId,
      beforeJson: jsonValue(snapshot(params.before)),
      afterJson: jsonValue(snapshot(params.after)),
      changedFieldsJson: jsonValue([`holdOrder.${params.commandType}`]),
    },
  });
}

function mapBusinessError(error: unknown): HoldOrderCommandError {
  if (error instanceof HoldOrderCommandError) return error;
  const message = error instanceof Error ? error.message : String(error || "留货命令执行失败");
  if (message.includes("留货单不存在")) {
    return new HoldOrderCommandError(404, "HOLD_ORDER_NOT_FOUND", message);
  }
  return new HoldOrderCommandError(409, "INVALID_HOLD_ORDER_STATE", message);
}

export function parseHoldOrderCommandInput(commandType: HoldOrderCommandType, value: unknown) {
  const schema =
    commandType === "CREATE"
      ? createSchema
      : commandType === "UPDATE"
        ? updateSchema
        : commandType === "VOID"
          ? voidSchema
          : deleteSchema;
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HoldOrderCommandError(
      400,
      "INVALID_REQUEST",
      result.error.issues[0]?.message || "请求参数无效"
    );
  }
  return result.data as CommandInput;
}

export async function executeHoldOrderCommand(params: {
  commandType: HoldOrderCommandType;
  identity: InternalManagementRequestIdentity;
  rawBody: string;
  input: CommandInput;
}) {
  if (
    params.identity.dataScope !== "self" ||
    !Number.isInteger(params.identity.websiteUserId) ||
    params.identity.websiteUserId <= 0
  ) {
    throw new HoldOrderCommandError(403, "WRITE_OWNER_MISMATCH", "留货命令只支持当前映射账号");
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
            "contractOrderId" in params.input ? Number(params.input.contractOrderId) : undefined,
          expectedVersion: params.input.expectedVersion,
        },
      });

      const userId = params.identity.websiteUserId;
      let before: HoldOrderDetail | null = null;
      let after: HoldOrderDetail | null = null;
      let result: HoldOrderCommandResult;
      const options = { executor: tx };

      if (params.commandType === "CREATE") {
        after = await createHoldOrder(
          userId,
          toCreatePayload(params.input as CreateInput),
          options
        );
        if (!after) {
          throw new HoldOrderCommandError(500, "INTERNAL_ERROR", "留货单创建失败");
        }
        result = serializeResult(params.commandType, after, writeControl.version);
      } else if (params.commandType === "UPDATE") {
        const input = params.input as UpdateInput;
        before = await getHoldOrderDetailById(userId, input.holdOrderId, tx);
        after = await updateHoldOrder(userId, input.holdOrderId, toUpdatePayload(input), options);
        if (!after) {
          throw new HoldOrderCommandError(500, "INTERNAL_ERROR", "留货单更新失败");
        }
        result = serializeResult(params.commandType, after, writeControl.version);
      } else if (params.commandType === "VOID") {
        const input = params.input as VoidInput;
        before = await getHoldOrderDetailById(userId, input.holdOrderId, tx);
        after = await voidHoldOrder(userId, input.holdOrderId, input.reason, options);
        result = serializeResult(params.commandType, after, writeControl.version);
      } else {
        const input = params.input as DeleteInput;
        before = await getHoldOrderDetailById(userId, input.holdOrderId, tx);
        await deleteHoldOrder(userId, input.holdOrderId, options);
        result = serializeDeletedResult({
          commandType: params.commandType,
          holdOrderId: input.holdOrderId,
          contractOrderId: before?.contractOrderId ?? null,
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
        deletedHoldOrderId: result.holdOrderId,
      });
      await tx.contractCommand.update({
        where: { id: command.id },
        data: {
          status: "SUCCEEDED",
          contractOrderId: result.contractOrderId,
          resultVersion: result.writeControlVersion,
          responseJson: jsonValue(result),
          completedAt: new Date(),
        },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof HoldOrderCommandError) throw error;
    const racedResult = await readExistingCommand(params.input.operationId, requestHash);
    if (racedResult) return racedResult;
    throw mapBusinessError(error);
  }
}
