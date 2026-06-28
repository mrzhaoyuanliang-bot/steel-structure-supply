import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  normalizeContractItems,
  summarizeContractItems,
  upsertContractCustomerProfile,
} from "@/lib/contracts";
import { formatDateKeyInShanghai, parseBusinessDate, toShanghaiSqlDateTime } from "@/lib/date";
import { findFavoriteListById } from "@/lib/favorite-lists";
import { prisma } from "@/lib/prisma";
import type { InternalManagementRequestIdentity } from "@/lib/internal-management-api/auth";

const decimalString = z.string().regex(/^\d+(?:\.\d+)?$/, "必须为非负十进制字符串");
const nullableDecimalString = decimalString.nullable().optional();
const nullableText = z.string().trim().max(500).nullable().optional();
const nullableShortText = z.string().trim().max(191).nullable().optional();

const commandItemSchema = z.object({
  sourceType: z.enum(["FAVORITE_LIST", "MANUAL"]).nullable().optional(),
  sourceFavoriteItemId: z.number().int().positive().nullable().optional(),
  productId: z.number().int().positive().nullable().optional(),
  favoriteKey: z.string().trim().max(255).nullable().optional(),
  productName: z.string().trim().min(1).max(191),
  spec: z.string().trim().max(255).nullable().optional(),
  thickness: z.string().trim().max(50).nullable().optional(),
  specDisplay: z.string().trim().max(255).nullable().optional(),
  quantityText: z.string().trim().max(255).nullable().optional(),
  quantityPiece: z.number().int().nonnegative().nullable().optional(),
  weight: nullableDecimalString,
  mappedPrice: nullableDecimalString,
  contractPrice: nullableDecimalString,
  amount: nullableDecimalString,
  remark: z.string().trim().max(255).nullable().optional(),
  sortOrder: z.number().int().nonnegative(),
});

const contractDraftSchema = z.object({
  operationId: z.string().uuid().max(64),
  reason: z.string().trim().max(255).nullable().optional(),
  managementCustomerId: z.string().trim().min(1).max(191),
  source: z.object({
    type: z.enum(["FAVORITE_LIST", "MANUAL"]),
    favoriteListId: z.number().int().positive().nullable().optional(),
    favoriteListNameSnapshot: nullableShortText,
    quoteGeneratedAt: nullableShortText,
    quoteSource: nullableShortText,
    quoteParameterVersion: nullableShortText,
  }),
  customerSnapshot: z.object({
    customerName: z.string().trim().max(100).nullable().optional(),
    customerPhone: z.string().trim().max(50).nullable().optional(),
    sellerName: z.string().trim().max(100).nullable().optional(),
    buyerName: z.string().trim().max(100).nullable().optional(),
    contactPerson: z.string().trim().max(50).nullable().optional(),
    contactPhone: z.string().trim().max(50).nullable().optional(),
    signDate: z.string().trim().max(40).nullable().optional(),
    signPlace: z.string().trim().max(100).nullable().optional(),
    deliveryPlace: z.string().trim().max(100).nullable().optional(),
  }),
  commercialTerms: z.object({
    priceMode: z.enum(["TAX_INCLUDED", "TAX_EXCLUDED"]).nullable().optional(),
    taxRate: nullableDecimalString,
    paymentMode: z.string().trim().max(100).nullable().optional(),
    remark: z.string().trim().max(255).nullable().optional(),
    termsExtra: nullableText,
  }),
  items: z.array(commandItemSchema).min(1).max(500),
});

const updateDraftSchema = contractDraftSchema.extend({
  contractId: z.number().int().positive(),
  expectedVersion: z.number().int().positive(),
});

const confirmSchema = z.object({
  operationId: z.string().uuid().max(64),
  reason: z.string().trim().max(255).nullable().optional(),
  contractId: z.number().int().positive(),
  expectedVersion: z.number().int().positive(),
});

export type ContractCommandType = "CREATE" | "UPDATE_DRAFT" | "CONFIRM";
type DraftInput = z.infer<typeof contractDraftSchema>;
type UpdateDraftInput = z.infer<typeof updateDraftSchema>;
type ConfirmInput = z.infer<typeof confirmSchema>;
type CommandInput = DraftInput | UpdateDraftInput | ConfirmInput;

export type ContractCommandResult = {
  contractId: number;
  contractNo: string;
  status: "DRAFT" | "CONFIRMED";
  version: number;
};

export class ContractCommandError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 500,
    public readonly code:
      | "INVALID_REQUEST"
      | "IDEMPOTENCY_CONFLICT"
      | "VERSION_CONFLICT"
      | "INVALID_CONTRACT_STATE"
      | "WRITE_OWNER_MISMATCH"
      | "CONTRACT_NOT_FOUND"
      | "INTERNAL_ERROR",
    message: string
  ) {
    super(message);
    this.name = "ContractCommandError";
  }
}

function jsonValue(value: unknown) {
  return value as Prisma.InputJsonValue;
}

function nullableNumber(value: string | null | undefined) {
  return value == null || value === "" ? null : Number(value);
}

function priceMode(value: DraftInput["commercialTerms"]["priceMode"]) {
  if (value === "TAX_INCLUDED") return "INCLUDED";
  if (value === "TAX_EXCLUDED") return "EXCLUDED";
  return null;
}

function normalizeDraft(input: DraftInput) {
  const items = normalizeContractItems(
    input.items.map((item) => ({
      sourceType: item.sourceType,
      sourceFavoriteItemId: item.sourceFavoriteItemId,
      productId: item.productId,
      key: item.favoriteKey,
      productName: item.productName,
      spec: item.spec,
      thickness: item.thickness,
      specDisplay: item.specDisplay,
      quantityText: item.quantityText,
      quantityPiece: item.quantityPiece,
      weight: nullableNumber(item.weight),
      mappedPrice: nullableNumber(item.mappedPrice),
      contractPrice: nullableNumber(item.contractPrice),
      remark: item.remark,
      sortOrder: item.sortOrder,
    }))
  );
  if (!items.length) {
    throw new ContractCommandError(400, "INVALID_REQUEST", "合同明细不能为空");
  }

  return {
    items,
    summary: summarizeContractItems(items),
    sourceFavoriteListId:
      input.source.type === "FAVORITE_LIST" ? input.source.favoriteListId || null : null,
    sourceSnapshot: {
      quoteGeneratedAt: input.source.quoteGeneratedAt || null,
      quoteSource: input.source.quoteSource || null,
      quoteParameterVersion: input.source.quoteParameterVersion || null,
    },
  };
}

export function parseContractCommandInput(commandType: ContractCommandType, value: unknown) {
  const schema =
    commandType === "CREATE"
      ? contractDraftSchema
      : commandType === "UPDATE_DRAFT"
        ? updateDraftSchema
        : confirmSchema;
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ContractCommandError(
      400,
      "INVALID_REQUEST",
      result.error.issues[0]?.message || "请求参数无效"
    );
  }
  return result.data as CommandInput;
}

export function hashContractCommandBody(body: string) {
  return createHash("sha256").update(body).digest("hex");
}

async function assertFavoriteListOwnership(websiteUserId: number, input: DraftInput) {
  if (input.source.type !== "FAVORITE_LIST") return;
  if (!input.source.favoriteListId) {
    throw new ContractCommandError(400, "INVALID_REQUEST", "收藏清单来源缺少清单 ID");
  }
  const list = await findFavoriteListById(websiteUserId, input.source.favoriteListId);
  if (!list) {
    throw new ContractCommandError(400, "INVALID_REQUEST", "来源收藏清单不存在");
  }
}

async function assertManagementWriteOwner(tx: Prisma.TransactionClient, websiteUserId: number) {
  const control = await tx.contractWriteControl.findUnique({
    where: { websiteUserId },
    select: { writeOwner: true },
  });
  const owner = control?.writeOwner || "WEBSITE";
  if (owner !== "MANAGEMENT") {
    throw new ContractCommandError(
      403,
      "WRITE_OWNER_MISMATCH",
      owner === "FROZEN" ? "当前账号合同写入已冻结" : "当前账号合同仍由网站维护"
    );
  }
}

async function nextContractNo(tx: Prisma.TransactionClient, now: Date) {
  const dateKey = formatDateKeyInShanghai(now);
  const businessDate = `${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}`;
  const prefix = `HT${dateKey}`;
  const nowSql = toShanghaiSqlDateTime(now);

  await tx.$executeRawUnsafe(
    `
      INSERT IGNORE INTO contract_daily_sequences (business_date, last_sequence, updated_at)
      VALUES (?, 0, ?)
    `,
    businessDate,
    nowSql
  );
  const sequenceRows = (await tx.$queryRawUnsafe(
    `
      SELECT last_sequence AS lastSequence
      FROM contract_daily_sequences
      WHERE business_date = ?
      FOR UPDATE
    `,
    businessDate
  )) as Array<{ lastSequence: number }>;
  const contractRows = (await tx.$queryRawUnsafe(
    `
      SELECT contract_no AS contractNo
      FROM contract_orders
      WHERE contract_no LIKE ?
      ORDER BY contract_no DESC
      LIMIT 1
      FOR UPDATE
    `,
    `${prefix}%`
  )) as Array<{ contractNo: string }>;

  const storedSequence = Number(sequenceRows[0]?.lastSequence || 0);
  const latestContractNo = String(contractRows[0]?.contractNo || "");
  const existingSequence = Number(latestContractNo.slice(prefix.length) || 0);
  const nextSequence = Math.max(storedSequence, existingSequence) + 1;
  if (nextSequence > 9999) {
    throw new ContractCommandError(409, "INVALID_CONTRACT_STATE", "当日合同编号已用完");
  }

  await tx.$executeRawUnsafe(
    `
      UPDATE contract_daily_sequences
      SET last_sequence = ?, updated_at = ?
      WHERE business_date = ?
    `,
    nextSequence,
    nowSql,
    businessDate
  );
  return `${prefix}${String(nextSequence).padStart(4, "0")}`;
}

function commandResultFromJson(value: Prisma.JsonValue | null): ContractCommandResult | null {
  if (!value || Array.isArray(value) || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  const contractId = Number(result.contractId);
  const version = Number(result.version);
  const status = result.status;
  const contractNo = String(result.contractNo || "");
  if (
    !Number.isInteger(contractId) ||
    contractId <= 0 ||
    !Number.isInteger(version) ||
    version <= 0 ||
    !contractNo ||
    (status !== "DRAFT" && status !== "CONFIRMED")
  ) {
    return null;
  }
  return { contractId, contractNo, status, version };
}

async function readExistingCommand(operationId: string, requestHash: string) {
  const existing = await prisma.contractCommand.findUnique({
    where: { operationId },
    select: { requestHash: true, status: true, responseJson: true },
  });
  if (!existing) return null;
  if (existing.requestHash !== requestHash) {
    throw new ContractCommandError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "相同 operationId 对应的请求内容不同"
    );
  }
  const result = commandResultFromJson(existing.responseJson);
  if (existing.status === "SUCCEEDED" && result) return result;
  throw new ContractCommandError(409, "IDEMPOTENCY_CONFLICT", "合同命令正在处理或未成功完成");
}

function contractSnapshot(contract: {
  id: number;
  contractNo: string;
  version: number;
  status: string;
  isPriceLocked: boolean;
  totalWeight: Prisma.Decimal | null;
  totalAmount: Prisma.Decimal | null;
  items: Array<{
    productName: string;
    specDisplay: string | null;
    quantityText: string | null;
    weight: Prisma.Decimal | null;
    contractPrice: Prisma.Decimal | null;
    amount: Prisma.Decimal | null;
    sortOrder: number;
  }>;
}) {
  return {
    id: contract.id,
    contractNo: contract.contractNo,
    version: contract.version,
    status: contract.status,
    isPriceLocked: contract.isPriceLocked,
    totalWeight: contract.totalWeight?.toString() || null,
    totalAmount: contract.totalAmount?.toString() || null,
    items: contract.items.map((item) => ({
      productName: item.productName,
      specDisplay: item.specDisplay,
      quantityText: item.quantityText,
      weight: item.weight?.toString() || null,
      contractPrice: item.contractPrice?.toString() || null,
      amount: item.amount?.toString() || null,
      sortOrder: item.sortOrder,
    })),
  };
}

async function createDraft(
  tx: Prisma.TransactionClient,
  commandId: bigint,
  identity: InternalManagementRequestIdentity,
  input: DraftInput
) {
  const normalized = normalizeDraft(input);
  const now = new Date();
  const contractNo = await nextContractNo(tx, now);
  const contract = await tx.contractOrder.create({
    data: {
      contractNo,
      userId: identity.websiteUserId,
      sourceType: input.source.type,
      sourceFavoriteListId: normalized.sourceFavoriteListId,
      customerName: input.customerSnapshot.customerName || null,
      customerPhone: input.customerSnapshot.customerPhone || null,
      signDate: parseBusinessDate(input.customerSnapshot.signDate),
      signPlace: input.customerSnapshot.signPlace || null,
      deliveryPlace: input.customerSnapshot.deliveryPlace || null,
      sellerName: input.customerSnapshot.sellerName || null,
      buyerName: input.customerSnapshot.buyerName || null,
      contactPerson: input.customerSnapshot.contactPerson || null,
      contactPhone: input.customerSnapshot.contactPhone || null,
      priceMode: priceMode(input.commercialTerms.priceMode),
      taxRate: nullableNumber(input.commercialTerms.taxRate),
      paymentMode: input.commercialTerms.paymentMode || null,
      isPriceLocked: false,
      status: "DRAFT",
      totalWeight: normalized.summary.totalWeight,
      totalAmount: normalized.summary.totalAmount,
      remark: input.commercialTerms.remark || null,
      termsExtra: input.commercialTerms.termsExtra || null,
      version: 1,
      managementCustomerId: input.managementCustomerId,
      managementEmployeeId: identity.employeeId,
      sourceListNameSnapshot: input.source.favoriteListNameSnapshot || null,
      sourceSnapshotJson: jsonValue(normalized.sourceSnapshot),
      items: {
        create: normalized.items.map((item) => ({
          sourceType: item.sourceType,
          sourceFavoriteItemId: item.sourceFavoriteItemId,
          productId: item.productId,
          key: item.key,
          productName: item.productName,
          spec: item.spec,
          thickness: item.thickness,
          specDisplay: item.specDisplay,
          quantityText: item.quantityText,
          quantityPiece: item.quantityPiece,
          weight: item.weight,
          mappedPrice: item.mappedPrice,
          contractPrice: item.contractPrice,
          amount: item.amount,
          remark: item.remark,
          sortOrder: item.sortOrder,
        })),
      },
    },
    include: { items: true },
  });

  await upsertContractCustomerProfile(tx, identity.websiteUserId, {
    customerName: input.customerSnapshot.customerName,
    customerPhone: input.customerSnapshot.customerPhone,
    buyerName: input.customerSnapshot.buyerName,
    deliveryPlace: input.customerSnapshot.deliveryPlace,
  });

  await tx.contractChangeAudit.create({
    data: {
      contractOrderId: contract.id,
      contractNo: contract.contractNo,
      websiteUserId: identity.websiteUserId,
      commandId,
      commandType: "CREATE",
      contractVersion: contract.version,
      employeeId: identity.employeeId,
      afterJson: jsonValue(contractSnapshot(contract)),
      changedFieldsJson: jsonValue(["contract", "items"]),
    },
  });

  return {
    contractId: contract.id,
    contractNo: contract.contractNo,
    status: "DRAFT" as const,
    version: contract.version,
  };
}

async function updateDraft(
  tx: Prisma.TransactionClient,
  commandId: bigint,
  identity: InternalManagementRequestIdentity,
  input: UpdateDraftInput
) {
  const normalized = normalizeDraft(input);
  const existing = await tx.contractOrder.findFirst({
    where: { id: input.contractId, userId: identity.websiteUserId },
    include: { items: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
  });
  if (!existing) {
    throw new ContractCommandError(404, "CONTRACT_NOT_FOUND", "合同不存在");
  }
  if (existing.status !== "DRAFT" || existing.isPriceLocked) {
    throw new ContractCommandError(409, "INVALID_CONTRACT_STATE", "当前合同不允许保存草稿");
  }
  if (existing.version !== input.expectedVersion) {
    throw new ContractCommandError(409, "VERSION_CONFLICT", "合同版本已变化，请刷新后重试");
  }

  const updated = await tx.contractOrder.updateMany({
    where: {
      id: input.contractId,
      userId: identity.websiteUserId,
      version: input.expectedVersion,
      status: "DRAFT",
      isPriceLocked: false,
    },
    data: {
      sourceType: input.source.type,
      sourceFavoriteListId: normalized.sourceFavoriteListId,
      customerName: input.customerSnapshot.customerName || null,
      customerPhone: input.customerSnapshot.customerPhone || null,
      signDate: parseBusinessDate(input.customerSnapshot.signDate),
      signPlace: input.customerSnapshot.signPlace || null,
      deliveryPlace: input.customerSnapshot.deliveryPlace || null,
      sellerName: input.customerSnapshot.sellerName || null,
      buyerName: input.customerSnapshot.buyerName || null,
      contactPerson: input.customerSnapshot.contactPerson || null,
      contactPhone: input.customerSnapshot.contactPhone || null,
      priceMode: priceMode(input.commercialTerms.priceMode),
      taxRate: nullableNumber(input.commercialTerms.taxRate),
      paymentMode: input.commercialTerms.paymentMode || null,
      totalWeight: normalized.summary.totalWeight,
      totalAmount: normalized.summary.totalAmount,
      remark: input.commercialTerms.remark || null,
      termsExtra: input.commercialTerms.termsExtra || null,
      managementCustomerId: input.managementCustomerId,
      managementEmployeeId: identity.employeeId,
      sourceListNameSnapshot: input.source.favoriteListNameSnapshot || null,
      sourceSnapshotJson: jsonValue(normalized.sourceSnapshot),
      version: { increment: 1 },
    },
  });
  if (updated.count !== 1) {
    throw new ContractCommandError(409, "VERSION_CONFLICT", "合同版本已变化，请刷新后重试");
  }

  await tx.contractItem.deleteMany({ where: { contractOrderId: input.contractId } });
  await tx.contractItem.createMany({
    data: normalized.items.map((item) => ({
      contractOrderId: input.contractId,
      sourceType: item.sourceType,
      sourceFavoriteItemId: item.sourceFavoriteItemId,
      productId: item.productId,
      key: item.key,
      productName: item.productName,
      spec: item.spec,
      thickness: item.thickness,
      specDisplay: item.specDisplay,
      quantityText: item.quantityText,
      quantityPiece: item.quantityPiece,
      weight: item.weight,
      mappedPrice: item.mappedPrice,
      contractPrice: item.contractPrice,
      amount: item.amount,
      remark: item.remark,
      sortOrder: item.sortOrder,
    })),
  });
  await upsertContractCustomerProfile(tx, identity.websiteUserId, {
    customerName: input.customerSnapshot.customerName,
    customerPhone: input.customerSnapshot.customerPhone,
    buyerName: input.customerSnapshot.buyerName,
    deliveryPlace: input.customerSnapshot.deliveryPlace,
  });

  const after = await tx.contractOrder.findUniqueOrThrow({
    where: { id: input.contractId },
    include: { items: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
  });
  await tx.contractChangeAudit.create({
    data: {
      contractOrderId: after.id,
      contractNo: after.contractNo,
      websiteUserId: identity.websiteUserId,
      commandId,
      commandType: "UPDATE_DRAFT",
      contractVersion: after.version,
      employeeId: identity.employeeId,
      beforeJson: jsonValue(contractSnapshot(existing)),
      afterJson: jsonValue(contractSnapshot(after)),
      changedFieldsJson: jsonValue(["contract", "items"]),
    },
  });

  return {
    contractId: after.id,
    contractNo: after.contractNo,
    status: "DRAFT" as const,
    version: after.version,
  };
}

async function confirmDraft(
  tx: Prisma.TransactionClient,
  commandId: bigint,
  identity: InternalManagementRequestIdentity,
  input: ConfirmInput
) {
  const existing = await tx.contractOrder.findFirst({
    where: { id: input.contractId, userId: identity.websiteUserId },
    include: { items: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
  });
  if (!existing) {
    throw new ContractCommandError(404, "CONTRACT_NOT_FOUND", "合同不存在");
  }
  if (existing.status !== "DRAFT" || existing.isPriceLocked) {
    throw new ContractCommandError(409, "INVALID_CONTRACT_STATE", "当前合同不允许确认");
  }
  if (existing.version !== input.expectedVersion) {
    throw new ContractCommandError(409, "VERSION_CONFLICT", "合同版本已变化，请刷新后重试");
  }

  const now = new Date();
  const updated = await tx.contractOrder.updateMany({
    where: {
      id: input.contractId,
      userId: identity.websiteUserId,
      version: input.expectedVersion,
      status: "DRAFT",
      isPriceLocked: false,
    },
    data: {
      status: "CONFIRMED",
      isPriceLocked: true,
      confirmedAt: now,
      confirmedByEmployeeId: identity.employeeId,
      managementEmployeeId: identity.employeeId,
      version: { increment: 1 },
    },
  });
  if (updated.count !== 1) {
    throw new ContractCommandError(409, "VERSION_CONFLICT", "合同版本已变化，请刷新后重试");
  }

  const after = await tx.contractOrder.findUniqueOrThrow({
    where: { id: input.contractId },
    include: { items: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
  });
  await tx.contractChangeAudit.create({
    data: {
      contractOrderId: after.id,
      contractNo: after.contractNo,
      websiteUserId: identity.websiteUserId,
      commandId,
      commandType: "CONFIRM",
      contractVersion: after.version,
      employeeId: identity.employeeId,
      beforeJson: jsonValue(contractSnapshot(existing)),
      afterJson: jsonValue(contractSnapshot(after)),
      changedFieldsJson: jsonValue([
        "status",
        "isPriceLocked",
        "confirmedAt",
        "confirmedByEmployeeId",
        "version",
      ]),
    },
  });

  return {
    contractId: after.id,
    contractNo: after.contractNo,
    status: "CONFIRMED" as const,
    version: after.version,
  };
}

export async function executeContractCommand(params: {
  commandType: ContractCommandType;
  identity: InternalManagementRequestIdentity;
  rawBody: string;
  input: CommandInput;
}) {
  if (
    params.identity.dataScope !== "self" ||
    !Number.isInteger(params.identity.websiteUserId) ||
    params.identity.websiteUserId <= 0
  ) {
    throw new ContractCommandError(403, "WRITE_OWNER_MISMATCH", "合同命令只支持当前映射账号");
  }

  const requestHash = hashContractCommandBody(params.rawBody);
  const existingResult = await readExistingCommand(params.input.operationId, requestHash);
  if (existingResult) return existingResult;

  if (params.commandType !== "CONFIRM") {
    await assertFavoriteListOwnership(params.identity.websiteUserId, params.input as DraftInput);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      await assertManagementWriteOwner(tx, params.identity.websiteUserId);
      const command = await tx.contractCommand.create({
        data: {
          operationId: params.input.operationId,
          requestId: params.identity.requestId,
          commandType: params.commandType,
          requestHash,
          status: "PROCESSING",
          websiteUserId: params.identity.websiteUserId,
          employeeId: params.identity.employeeId,
          contractOrderId:
            "contractId" in params.input ? Number(params.input.contractId) : undefined,
          expectedVersion:
            "expectedVersion" in params.input ? Number(params.input.expectedVersion) : undefined,
        },
      });

      const result =
        params.commandType === "CREATE"
          ? await createDraft(tx, command.id, params.identity, params.input as DraftInput)
          : params.commandType === "UPDATE_DRAFT"
            ? await updateDraft(tx, command.id, params.identity, params.input as UpdateDraftInput)
            : await confirmDraft(tx, command.id, params.identity, params.input as ConfirmInput);

      await tx.contractCommand.update({
        where: { id: command.id },
        data: {
          status: "SUCCEEDED",
          contractOrderId: result.contractId,
          resultVersion: result.version,
          responseJson: jsonValue(result),
          completedAt: new Date(),
        },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof ContractCommandError) throw error;
    const racedResult = await readExistingCommand(params.input.operationId, requestHash);
    if (racedResult) return racedResult;
    console.error("执行经营系统合同命令失败:", error);
    throw new ContractCommandError(500, "INTERNAL_ERROR", "合同命令执行失败");
  }
}
