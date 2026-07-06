import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config({ path: ".env" });

const remoteUrl = String(process.env.DATABASE_URL || "");
if (!remoteUrl) throw new Error("DATABASE_URL 未配置");

const databaseName = `gxt_hold_order_command_${Date.now()}`;
const localServerUrl = "mysql://root@127.0.0.1:3306";
const localDatabaseUrl = `${localServerUrl}/${databaseName}`;
const tableNames = [
  "user",
  "user_feature_permission",
  "favorite_lists",
  "favorite_list_items",
  "suppliers",
  "contract_orders",
  "contract_items",
  "contract_write_controls",
  "contract_commands",
  "contract_change_audits",
  "contract_closures",
  "hold_orders",
  "hold_order_items",
  "inventories",
  "loading_orders",
  "delivery_orders",
  "delivery_order_items",
  "delivery_order_loading_orders",
  "settlement_orders",
  "settlement_items",
  "settlement_fees",
  "payment_records",
  "purchase_orders",
  "purchase_order_items",
  "purchase_order_fees",
  "purchase_payment_records",
  "purchase_order_payment_adjustments",
  "sales_invoice_records",
  "purchase_invoice_records",
  "operationlog",
];

function identity(requestId: string) {
  return {
    clientId: "management-system",
    keyId: "rehearsal",
    timestamp: Math.floor(Date.now() / 1000),
    requestId,
    employeeId: "employee-hold-rehearsal",
    websiteUserId: 910001,
    dataScope: "self" as const,
  };
}

function createBody(operationId: string, expectedVersion: number, quantityTon: string) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库留货命令验收",
    contractOrderId: 1,
    factoryName: "测试仓库",
    supplierNameSnapshot: "测试供应商",
    remark: "留货命令隔离测试",
    items: [
      {
        key: "hold-key-1",
        productNameSnapshot: "热轧带钢",
        productCategorySnapshot: "热轧带钢",
        originalSpecSnapshot: "355*2.5",
        specSnapshot: "355*2.5",
        quantityTon,
      },
    ],
  };
}

function updateBody(
  operationId: string,
  expectedVersion: number,
  holdOrderId: number,
  itemId: number,
  quantityTon: string
) {
  return {
    operationId,
    expectedVersion,
    holdOrderId,
    factoryName: "更新后仓库",
    supplierNameSnapshot: "更新后供应商",
    remark: "留货更新隔离测试",
    items: [
      {
        id: itemId,
        key: "hold-key-1",
        productNameSnapshot: "热轧带钢",
        productCategorySnapshot: "热轧带钢",
        originalSpecSnapshot: "355*2.5",
        specSnapshot: "355*2.5",
        quantityTon,
      },
    ],
  };
}

function voidBody(operationId: string, expectedVersion: number, holdOrderId: number) {
  return {
    operationId,
    expectedVersion,
    holdOrderId,
    reason: "隔离库作废验收",
  };
}

function deleteBody(operationId: string, expectedVersion: number, holdOrderId: number) {
  return {
    operationId,
    expectedVersion,
    holdOrderId,
  };
}

async function cloneRequiredSchema(remote: mysql.Connection, local: mysql.Connection) {
  await local.query(
    `CREATE DATABASE \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await local.query(`USE \`${databaseName}\``);
  await local.query("SET FOREIGN_KEY_CHECKS = 0");

  const pending = new Map<string, string>();
  for (const tableName of tableNames) {
    const [rows] = await remote.query<mysql.RowDataPacket[]>(`SHOW CREATE TABLE \`${tableName}\``);
    const createSql = String(rows[0]?.["Create Table"] || "");
    if (!createSql) throw new Error(`无法读取表结构: ${tableName}`);
    pending.set(tableName, createSql);
  }

  while (pending.size > 0) {
    let progressed = false;
    for (const [tableName, createSql] of Array.from(pending.entries())) {
      try {
        await local.query(createSql);
        pending.delete(tableName);
        progressed = true;
      } catch (error) {
        if (pending.size === 1) throw error;
      }
    }
    if (!progressed) {
      throw new Error(`无法创建隔离库表结构: ${Array.from(pending.keys()).join(", ")}`);
    }
  }

  await local.query("SET FOREIGN_KEY_CHECKS = 1");
}

async function seedBaseRows(local: mysql.Connection) {
  await local.query(
    `
      INSERT INTO user (id, phone, role, createdAt, updatedAt)
      VALUES (910001, '13910000001', 'user', NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO user_feature_permission
        (userId, featureKey, enabled, createdAt, updatedAt)
      VALUES
        (910001, 'favorites.hold_order', 1, NOW(3), NOW(3)),
        (910001, 'customer_quote_list', 1, NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO contract_write_controls
        (website_user_id, write_owner, version, reason, changed_by_employee_id, created_at, updated_at)
      VALUES
        (910001, 'MANAGEMENT', 4, '隔离库留货命令验收', 'employee-hold-rehearsal', NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO contract_orders
        (
          id, contract_no, user_id, source_type, buyer_name, status, is_price_locked,
          total_weight, total_amount, version, confirmed_at, confirmed_by_employee_id,
          created_at, updated_at
        )
      VALUES
        (
          1, 'HT202607010001', 910001, 'MANUAL', '隔离库测试客户', 'CONFIRMED', 1,
          2.000, 7000.00, 3, NOW(3), 'employee-hold-rehearsal', NOW(3), NOW(3)
        )
    `
  );
  await local.query(
    `
      INSERT INTO contract_items
        (
          id, contract_order_id, source_type, \`key\`, product_name, spec, spec_display,
          quantity_text, weight, contract_price, amount, sort_order, created_at, updated_at
        )
      VALUES
        (
          1, 1, 'MANUAL', 'hold-key-1', '热轧带钢', '355*2.5', '355*2.5',
          '2.000吨', 2.000, 3500.00, 7000.00, 0, NOW(3), NOW(3)
        )
    `
  );
}

async function setWriteControl(
  prisma: {
    contractWriteControl: {
      update: (args: {
        where: { websiteUserId: number };
        data: { writeOwner: string; version: number };
      }) => Promise<unknown>;
    };
  },
  writeOwner: "MANAGEMENT" | "FROZEN" | "WEBSITE",
  version: number
) {
  await prisma.contractWriteControl.update({
    where: { websiteUserId: 910001 },
    data: { writeOwner, version },
  });
}

async function executeCommand(params: {
  executeHoldOrderCommand: typeof import("../../src/lib/internal-management-api/hold-order-commands").executeHoldOrderCommand;
  parseHoldOrderCommandInput: typeof import("../../src/lib/internal-management-api/hold-order-commands").parseHoldOrderCommandInput;
  commandType: "CREATE" | "UPDATE" | "VOID" | "DELETE";
  payload: Record<string, unknown>;
}) {
  const rawBody = JSON.stringify(params.payload);
  return params.executeHoldOrderCommand({
    commandType: params.commandType,
    identity: identity(randomUUID()),
    rawBody,
    input: params.parseHoldOrderCommandInput(params.commandType, params.payload),
  });
}

async function assertVersionConflict(params: {
  HoldOrderCommandError: typeof import("../../src/lib/internal-management-api/hold-order-commands").HoldOrderCommandError;
  executeHoldOrderCommand: typeof import("../../src/lib/internal-management-api/hold-order-commands").executeHoldOrderCommand;
  parseHoldOrderCommandInput: typeof import("../../src/lib/internal-management-api/hold-order-commands").parseHoldOrderCommandInput;
  commandType: "CREATE" | "UPDATE" | "VOID" | "DELETE";
  payload: Record<string, unknown>;
}) {
  await assert.rejects(
    executeCommand({
      executeHoldOrderCommand: params.executeHoldOrderCommand,
      parseHoldOrderCommandInput: params.parseHoldOrderCommandInput,
      commandType: params.commandType,
      payload: params.payload,
    }),
    (error) => error instanceof params.HoldOrderCommandError && error.code === "VERSION_CONFLICT"
  );
}

async function assertFrozenRejected(params: {
  prisma: {
    contractWriteControl: {
      update: (args: {
        where: { websiteUserId: number };
        data: { writeOwner: string; version: number };
      }) => Promise<unknown>;
    };
  };
  HoldOrderCommandError: typeof import("../../src/lib/internal-management-api/hold-order-commands").HoldOrderCommandError;
  executeHoldOrderCommand: typeof import("../../src/lib/internal-management-api/hold-order-commands").executeHoldOrderCommand;
  parseHoldOrderCommandInput: typeof import("../../src/lib/internal-management-api/hold-order-commands").parseHoldOrderCommandInput;
  commandType: "CREATE" | "UPDATE" | "VOID" | "DELETE";
  payload: Record<string, unknown>;
  frozenVersion: number;
  restoreVersion: number;
}) {
  await setWriteControl(params.prisma, "FROZEN", params.frozenVersion);
  await assert.rejects(
    executeCommand({
      executeHoldOrderCommand: params.executeHoldOrderCommand,
      parseHoldOrderCommandInput: params.parseHoldOrderCommandInput,
      commandType: params.commandType,
      payload: params.payload,
    }),
    (error) =>
      error instanceof params.HoldOrderCommandError && error.code === "WRITE_OWNER_MISMATCH"
  );
  await setWriteControl(params.prisma, "MANAGEMENT", params.restoreVersion);
}

async function main() {
  const remote = await mysql.createConnection(remoteUrl);
  const local = await mysql.createConnection(localServerUrl);

  try {
    await cloneRequiredSchema(remote, local);
    await local.query(`USE \`${databaseName}\``);
    await seedBaseRows(local);
    process.env.DATABASE_URL = localDatabaseUrl;

    const { prisma } = await import("../../src/lib/prisma");
    const { HoldOrderCommandError, executeHoldOrderCommand, parseHoldOrderCommandInput } =
      await import("../../src/lib/internal-management-api/hold-order-commands");

    const normalPayload = createBody(randomUUID(), 4, "1.000");
    const created = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "CREATE",
      payload: normalPayload,
    });
    assert.equal(created.status, "ACTIVE");
    assert.equal(created.contractOrderId, 1);
    assert.equal(created.writeControlVersion, 4);
    assert.equal(created.holdOrder?.items[0]?.quantityTon, "1.000");

    const createRepeated = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "CREATE",
      payload: normalPayload,
    });
    assert.deepEqual(createRepeated, created);
    assert.equal(await prisma.holdOrder.count(), 1);

    const overLimitPayload = createBody(randomUUID(), 4, "2.000");
    await assert.rejects(
      executeCommand({
        executeHoldOrderCommand,
        parseHoldOrderCommandInput,
        commandType: "CREATE",
        payload: overLimitPayload,
      }),
      (error) => error instanceof HoldOrderCommandError && error.code === "INVALID_HOLD_ORDER_STATE"
    );
    assert.equal(await prisma.holdOrder.count(), 1);

    await assertVersionConflict({
      HoldOrderCommandError,
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "CREATE",
      payload: createBody(randomUUID(), 3, "0.500"),
    });

    await assertFrozenRejected({
      prisma,
      HoldOrderCommandError,
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "CREATE",
      payload: createBody(randomUUID(), 5, "0.500"),
      frozenVersion: 5,
      restoreVersion: 6,
    });

    const createdItemId = Number(created.holdOrder?.items[0]?.id || 0);
    assert.ok(createdItemId > 0);
    const updatePayload = updateBody(randomUUID(), 6, created.holdOrderId, createdItemId, "0.800");
    const updated = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "UPDATE",
      payload: updatePayload,
    });
    assert.equal(updated.holdOrderCommandType, "UPDATE");
    assert.equal(updated.holdOrder?.factoryName, "更新后仓库");
    assert.equal(updated.holdOrder?.items[0]?.quantityTon, "0.800");
    const updateRepeated = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "UPDATE",
      payload: updatePayload,
    });
    assert.deepEqual(updateRepeated, updated);
    await assertVersionConflict({
      HoldOrderCommandError,
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "UPDATE",
      payload: updateBody(randomUUID(), 5, created.holdOrderId, createdItemId, "0.700"),
    });
    await assertFrozenRejected({
      prisma,
      HoldOrderCommandError,
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "UPDATE",
      payload: updateBody(randomUUID(), 7, created.holdOrderId, createdItemId, "0.700"),
      frozenVersion: 7,
      restoreVersion: 8,
    });

    const voidCreatePayload = createBody(randomUUID(), 8, "0.300");
    const voidTarget = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "CREATE",
      payload: voidCreatePayload,
    });
    const voidPayload = voidBody(randomUUID(), 8, voidTarget.holdOrderId);
    const voided = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "VOID",
      payload: voidPayload,
    });
    assert.equal(voided.holdOrderCommandType, "VOID");
    assert.equal(voided.status, "VOID");
    assert.match(String(voided.holdOrder?.remark || ""), /作废原因/);
    const voidRepeated = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "VOID",
      payload: voidPayload,
    });
    assert.deepEqual(voidRepeated, voided);
    await assertVersionConflict({
      HoldOrderCommandError,
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "VOID",
      payload: voidBody(randomUUID(), 7, voidTarget.holdOrderId),
    });
    await assertFrozenRejected({
      prisma,
      HoldOrderCommandError,
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "VOID",
      payload: voidBody(randomUUID(), 9, voidTarget.holdOrderId),
      frozenVersion: 9,
      restoreVersion: 10,
    });

    const deleteTarget = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "CREATE",
      payload: createBody(randomUUID(), 10, "0.300"),
    });
    const deletePayload = deleteBody(randomUUID(), 10, deleteTarget.holdOrderId);
    const deleted = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "DELETE",
      payload: deletePayload,
    });
    assert.equal(deleted.holdOrderCommandType, "DELETE");
    assert.equal(deleted.status, "DELETED");
    assert.equal(
      await prisma.holdOrder.findUnique({ where: { id: deleteTarget.holdOrderId } }),
      null
    );
    const deleteRepeated = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "DELETE",
      payload: deletePayload,
    });
    assert.deepEqual(deleteRepeated, deleted);
    await assertVersionConflict({
      HoldOrderCommandError,
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "DELETE",
      payload: deleteBody(randomUUID(), 9, created.holdOrderId),
    });
    await assertFrozenRejected({
      prisma,
      HoldOrderCommandError,
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "DELETE",
      payload: deleteBody(randomUUID(), 11, created.holdOrderId),
      frozenVersion: 11,
      restoreVersion: 12,
    });

    const blockedTarget = await executeCommand({
      executeHoldOrderCommand,
      parseHoldOrderCommandInput,
      commandType: "CREATE",
      payload: createBody(randomUUID(), 12, "0.200"),
    });
    await local.query(
      `
        INSERT INTO loading_orders
          (id, userId, holdOrderId, contract_order_id, contract_no_snapshot, buyer_name_snapshot, factoryName, itemCount, createdAt, updatedAt)
        VALUES
          (700001, 910001, ?, 1, 'HT202607010001', '隔离库测试客户', '测试仓库', 1, NOW(3), NOW(3))
      `,
      [blockedTarget.holdOrderId]
    );
    await local.query(
      `
        INSERT INTO delivery_orders
          (id, delivery_no, user_id, contract_order_id, contract_no_snapshot, buyer_name_snapshot, hold_order_id,
           consignee_name, consignee_phone, truck_plate, item_count, created_at, updated_at)
        VALUES
          (700001, 'DEL202607010001', 910001, 1, 'HT202607010001', '隔离库测试客户', ?,
           '隔离库收货人', '13800000000', '津A00001', 1, NOW(3), NOW(3))
      `,
      [blockedTarget.holdOrderId]
    );
    await local.query(
      `
        INSERT INTO delivery_order_loading_orders
          (delivery_order_id, loading_order_id, loading_order_no_snapshot, factory_name_snapshot, created_at)
        VALUES
          (700001, 700001, 'LOAD700001', '测试仓库', NOW(3))
      `
    );
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      await assert.rejects(
        executeCommand({
          executeHoldOrderCommand,
          parseHoldOrderCommandInput,
          commandType: "DELETE",
          payload: deleteBody(randomUUID(), 12, blockedTarget.holdOrderId),
        }),
        (error) =>
          error instanceof HoldOrderCommandError && error.code === "INVALID_HOLD_ORDER_STATE"
      );
    } finally {
      console.error = originalConsoleError;
    }
    assert.notEqual(
      await prisma.holdOrder.findUnique({ where: { id: blockedTarget.holdOrderId } }),
      null
    );

    const processingCount = await prisma.contractCommand.count({ where: { status: "PROCESSING" } });
    assert.equal(processingCount, 0);
    assert.equal(await prisma.contractChangeAudit.count(), 7);
    assert.equal(await prisma.contractCommand.count(), 7);

    console.log(
      JSON.stringify({
        ok: true,
        holdOrderId: created.holdOrderId,
        commandCount: await prisma.contractCommand.count(),
        auditCount: await prisma.contractChangeAudit.count(),
        processingCount,
      })
    );
    await prisma.$disconnect();
  } finally {
    await local.query(`DROP DATABASE IF EXISTS \`${databaseName}\``);
    await remote.end();
    await local.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
