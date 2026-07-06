import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config({ path: ".env" });

const remoteUrl = String(process.env.DATABASE_URL || "");
if (!remoteUrl) throw new Error("DATABASE_URL 未配置");

const databaseName = `gxt_loading_order_command_${Date.now()}`;
const localServerUrl = "mysql://root@127.0.0.1:3306";
const localDatabaseUrl = `${localServerUrl}/${databaseName}`;
const tableNames = [
  "user",
  "user_feature_permission",
  "product",
  "pipe_matrix",
  "steel_profile_price",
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
  "inventory_conversions",
  "loading_orders",
  "loading_order_items",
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

type LoadingCommandType = "CREATE_FROM_INVENTORY" | "UPDATE" | "DELETE";

function identity(requestId: string) {
  return {
    clientId: "management-system",
    keyId: "rehearsal",
    timestamp: Math.floor(Date.now() / 1000),
    requestId,
    employeeId: "employee-loading-rehearsal",
    websiteUserId: 930001,
    dataScope: "self" as const,
  };
}

function createFromInventoryBody(
  operationId: string,
  expectedVersion: number,
  inventoryIds: number[]
) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库装车创建验收",
    inventoryIds,
  };
}

function updateBody(
  operationId: string,
  expectedVersion: number,
  loadingOrderId: number,
  itemId: number,
  quantityTon: number
) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库装车编辑验收",
    loadingOrderId,
    companyName: "隔离库提货公司",
    pickupPerson: "测试提货人",
    truckPlate: "津A12345",
    items: [{ id: itemId, quantityTon }],
  };
}

function deleteBody(operationId: string, expectedVersion: number, loadingOrderId: number) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库装车删除验收",
    loadingOrderId,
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

async function seedHoldAndInventory(
  local: mysql.Connection,
  input: {
    holdOrderId: number;
    holdOrderItemId: number;
    inventoryId: number;
    contractId: number;
    userId?: number;
    itemKey: string;
    quantity: string;
    availableQuantity: string;
  }
) {
  await local.query(
    `
      INSERT INTO hold_orders
        (
          id, userId, contract_order_id, contract_no_snapshot, buyer_name_snapshot,
          supplier_name_snapshot, factoryName, status, itemCount, remark, createdAt, updatedAt
        )
      VALUES
        (?, ?, ?, ?, '隔离库装车客户', '隔离库供应商', '隔离库仓库',
         'ACTIVE', 1, '装车命令隔离测试', NOW(3), NOW(3))
    `,
    [
      input.holdOrderId,
      input.userId ?? 930001,
      input.contractId,
      `HT20260702${String(input.contractId).padStart(4, "0")}`,
    ]
  );
  await local.query(
    `
      INSERT INTO hold_order_items
        (
          id, holdOrderId, productId, \`key\`, productNameSnapshot,
          product_category_snapshot, original_spec_snapshot, specSnapshot,
          quantityTon, createdAt, updatedAt
        )
      VALUES
        (?, ?, NULL, ?, '热轧带钢', '热轧带钢', '355*2.5', '355*2.5', ?, NOW(3), NOW(3))
    `,
    [input.holdOrderItemId, input.holdOrderId, input.itemKey, input.quantity]
  );
  await local.query(
    `
      INSERT INTO inventories
        (
          id, user_id, contract_id, hold_order_id, hold_order_item_id, source_type, source_id,
          source_item_key, product_name, product_category, original_spec, current_spec,
          quantity, available_quantity, unit, weight, created_at, updated_at
        )
      VALUES
        (?, ?, ?, ?, ?, 'HOLD_ORDER', ?, ?, '热轧带钢', '热轧带钢', '355*2.5', '355*2.5',
         ?, ?, '吨', ?, NOW(3), NOW(3))
    `,
    [
      input.inventoryId,
      input.userId ?? 930001,
      input.contractId,
      input.holdOrderId,
      input.holdOrderItemId,
      input.holdOrderItemId,
      input.itemKey,
      input.quantity,
      input.availableQuantity,
      input.availableQuantity,
    ]
  );
}

async function seedBaseRows(local: mysql.Connection) {
  await local.query(
    `
      INSERT INTO user (id, phone, role, createdAt, updatedAt)
      VALUES
        (930001, '13930000001', 'user', NOW(3), NOW(3)),
        (930002, '13930000002', 'user', NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO user_feature_permission
        (userId, featureKey, enabled, createdAt, updatedAt)
      VALUES
        (930001, 'favorites.hold_order', 1, NOW(3), NOW(3)),
        (930001, 'customer_quote_list', 1, NOW(3), NOW(3)),
        (930002, 'favorites.hold_order', 1, NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO suppliers (id, name, createdAt, updatedAt)
      VALUES (930001, '隔离库供应商', NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO contract_write_controls
        (website_user_id, write_owner, version, reason, changed_by_employee_id, created_at, updated_at)
      VALUES
        (930001, 'MANAGEMENT', 4, '隔离库装车命令验收', 'employee-loading-rehearsal', NOW(3), NOW(3))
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
        (1, 'HT202607020001', 930001, 'MANUAL', '隔离库装车客户', 'CONFIRMED', 1,
         8.000, 28000.00, 3, NOW(3), 'employee-loading-rehearsal', NOW(3), NOW(3)),
        (2, 'HT202607020002', 930001, 'MANUAL', '隔离库装车客户', 'CONFIRMED', 1,
         2.000, 7000.00, 3, NOW(3), 'employee-loading-rehearsal', NOW(3), NOW(3))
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
        (1, 1, 'MANUAL', 'loading-key-1', '热轧带钢', '355*2.5', '355*2.5',
         '1.000吨', 1.000, 3500.00, 3500.00, 0, NOW(3), NOW(3)),
        (2, 2, 'MANUAL', 'loading-key-cross', '热轧带钢', '450*3.0', '450*3.0',
         '1.000吨', 1.000, 3500.00, 3500.00, 0, NOW(3), NOW(3))
    `
  );

  await seedHoldAndInventory(local, {
    holdOrderId: 1,
    holdOrderItemId: 1,
    inventoryId: 1,
    contractId: 1,
    itemKey: "loading-key-1",
    quantity: "1.000",
    availableQuantity: "1.000",
  });
  await seedHoldAndInventory(local, {
    holdOrderId: 2,
    holdOrderItemId: 2,
    inventoryId: 2,
    contractId: 1,
    itemKey: "loading-key-2",
    quantity: "1.000",
    availableQuantity: "1.000",
  });
  await seedHoldAndInventory(local, {
    holdOrderId: 3,
    holdOrderItemId: 3,
    inventoryId: 3,
    contractId: 2,
    itemKey: "loading-key-cross",
    quantity: "1.000",
    availableQuantity: "1.000",
  });
  await seedHoldAndInventory(local, {
    holdOrderId: 4,
    holdOrderItemId: 4,
    inventoryId: 4,
    contractId: 1,
    itemKey: "loading-key-empty",
    quantity: "1.000",
    availableQuantity: "0.000",
  });
  await seedHoldAndInventory(local, {
    holdOrderId: 5,
    holdOrderItemId: 5,
    inventoryId: 5,
    contractId: 1,
    itemKey: "loading-key-other-user",
    quantity: "1.000",
    availableQuantity: "1.000",
    userId: 930002,
  });
  await seedHoldAndInventory(local, {
    holdOrderId: 6,
    holdOrderItemId: 6,
    inventoryId: 6,
    contractId: 1,
    itemKey: "loading-key-delete",
    quantity: "0.500",
    availableQuantity: "0.500",
  });
  await seedHoldAndInventory(local, {
    holdOrderId: 7,
    holdOrderItemId: 7,
    inventoryId: 7,
    contractId: 1,
    itemKey: "loading-key-delivered",
    quantity: "0.500",
    availableQuantity: "0.500",
  });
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
    where: { websiteUserId: 930001 },
    data: { writeOwner, version },
  });
}

async function executeCommand(params: {
  executeLoadingOrderCommand: typeof import("../../src/lib/internal-management-api/loading-order-commands").executeLoadingOrderCommand;
  parseLoadingOrderCommandInput: typeof import("../../src/lib/internal-management-api/loading-order-commands").parseLoadingOrderCommandInput;
  commandType: LoadingCommandType;
  payload: Record<string, unknown>;
}) {
  const rawBody = JSON.stringify(params.payload);
  return params.executeLoadingOrderCommand({
    commandType: params.commandType,
    identity: identity(randomUUID()),
    rawBody,
    input: params.parseLoadingOrderCommandInput(params.commandType, params.payload),
  });
}

async function assertCommandError(params: {
  LoadingOrderCommandError: typeof import("../../src/lib/internal-management-api/loading-order-commands").LoadingOrderCommandError;
  executeLoadingOrderCommand: typeof import("../../src/lib/internal-management-api/loading-order-commands").executeLoadingOrderCommand;
  parseLoadingOrderCommandInput: typeof import("../../src/lib/internal-management-api/loading-order-commands").parseLoadingOrderCommandInput;
  commandType: LoadingCommandType;
  payload: Record<string, unknown>;
  code: string;
}) {
  await assert.rejects(
    executeCommand({
      executeLoadingOrderCommand: params.executeLoadingOrderCommand,
      parseLoadingOrderCommandInput: params.parseLoadingOrderCommandInput,
      commandType: params.commandType,
      payload: params.payload,
    }),
    (error) => error instanceof params.LoadingOrderCommandError && error.code === params.code
  );
}

async function assertWriteOwnerRejected(params: {
  prisma: {
    contractWriteControl: {
      update: (args: {
        where: { websiteUserId: number };
        data: { writeOwner: string; version: number };
      }) => Promise<unknown>;
    };
  };
  LoadingOrderCommandError: typeof import("../../src/lib/internal-management-api/loading-order-commands").LoadingOrderCommandError;
  executeLoadingOrderCommand: typeof import("../../src/lib/internal-management-api/loading-order-commands").executeLoadingOrderCommand;
  parseLoadingOrderCommandInput: typeof import("../../src/lib/internal-management-api/loading-order-commands").parseLoadingOrderCommandInput;
  writeOwner: "FROZEN" | "WEBSITE";
  version: number;
}) {
  await setWriteControl(params.prisma, params.writeOwner, params.version);
  await assertCommandError({
    LoadingOrderCommandError: params.LoadingOrderCommandError,
    executeLoadingOrderCommand: params.executeLoadingOrderCommand,
    parseLoadingOrderCommandInput: params.parseLoadingOrderCommandInput,
    commandType: "CREATE_FROM_INVENTORY",
    payload: createFromInventoryBody(randomUUID(), params.version, [2]),
    code: "WRITE_OWNER_MISMATCH",
  });
}

async function readInventoryQuantity(local: mysql.Connection, inventoryId: number) {
  const [rows] = await local.query<mysql.RowDataPacket[]>(
    `SELECT quantity, available_quantity AS availableQuantity FROM inventories WHERE id = ?`,
    [inventoryId]
  );
  return {
    quantity: Number(rows[0]?.quantity || 0).toFixed(3),
    availableQuantity: Number(rows[0]?.availableQuantity || 0).toFixed(3),
  };
}

async function markLoadingOrderDelivered(local: mysql.Connection, loadingOrderId: number) {
  await local.query(
    `
      INSERT INTO delivery_orders
        (
          id, delivery_no, user_id, contract_order_id, contract_no_snapshot, buyer_name_snapshot,
          consignee_name, consignee_phone, truck_plate, status, item_count, created_at, updated_at
        )
      VALUES
        (900001, 'DO202607020001', 930001, 1, 'HT202607020001', '隔离库装车客户',
         '隔离库收货人', '13800000000', '津A12345', 'draft', 0, NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO delivery_order_loading_orders
        (delivery_order_id, loading_order_id, loading_order_no_snapshot, factory_name_snapshot, created_at)
      VALUES
        (900001, ?, ?, '隔离库仓库', NOW(3))
    `,
    [loadingOrderId, `LO-${loadingOrderId}`]
  );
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
    const { LoadingOrderCommandError, executeLoadingOrderCommand, parseLoadingOrderCommandInput } =
      await import("../../src/lib/internal-management-api/loading-order-commands");

    const createPayload = createFromInventoryBody(randomUUID(), 4, [1]);
    const created = await executeCommand({
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "CREATE_FROM_INVENTORY",
      payload: createPayload,
    });
    assert.equal(created.loadingOrderCommandType, "CREATE_FROM_INVENTORY");
    assert.equal(created.contractId, 1);
    assert.equal(created.loadingOrder?.items.length, 1);
    assert.deepEqual(await readInventoryQuantity(local, 1), {
      quantity: "0.000",
      availableQuantity: "0.000",
    });

    const createRepeated = await executeCommand({
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "CREATE_FROM_INVENTORY",
      payload: createPayload,
    });
    assert.deepEqual(createRepeated, created);
    assert.equal(await prisma.loadingOrder.count(), 1);

    await assertCommandError({
      LoadingOrderCommandError,
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "CREATE_FROM_INVENTORY",
      payload: createFromInventoryBody(randomUUID(), 3, [2]),
      code: "VERSION_CONFLICT",
    });

    await assertWriteOwnerRejected({
      prisma,
      LoadingOrderCommandError,
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      writeOwner: "FROZEN",
      version: 5,
    });
    await assertWriteOwnerRejected({
      prisma,
      LoadingOrderCommandError,
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      writeOwner: "WEBSITE",
      version: 6,
    });
    await setWriteControl(prisma, "MANAGEMENT", 8);

    await assertCommandError({
      LoadingOrderCommandError,
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "CREATE_FROM_INVENTORY",
      payload: createFromInventoryBody(randomUUID(), 8, [2, 3]),
      code: "INVALID_LOADING_ORDER_STATE",
    });
    await assertCommandError({
      LoadingOrderCommandError,
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "CREATE_FROM_INVENTORY",
      payload: createFromInventoryBody(randomUUID(), 8, [4]),
      code: "INVALID_LOADING_ORDER_STATE",
    });
    await assertCommandError({
      LoadingOrderCommandError,
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "CREATE_FROM_INVENTORY",
      payload: createFromInventoryBody(randomUUID(), 8, [5]),
      code: "INVENTORY_NOT_FOUND",
    });

    const itemId = Number(created.loadingOrder?.items[0]?.id || 0);
    assert.ok(itemId > 0);
    const updatePayload = updateBody(randomUUID(), 8, created.loadingOrderId, itemId, 0.6);
    const updated = await executeCommand({
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "UPDATE",
      payload: updatePayload,
    });
    assert.equal(updated.loadingOrderCommandType, "UPDATE");
    assert.equal(updated.loadingOrder?.items[0]?.quantityTon, "0.600");
    assert.deepEqual(await readInventoryQuantity(local, 1), {
      quantity: "0.400",
      availableQuantity: "0.400",
    });
    const updateRepeated = await executeCommand({
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "UPDATE",
      payload: updatePayload,
    });
    assert.deepEqual(updateRepeated, updated);

    await assertCommandError({
      LoadingOrderCommandError,
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "UPDATE",
      payload: updateBody(randomUUID(), 8, created.loadingOrderId, itemId, 1.1),
      code: "NEED_SUPPLEMENT_HOLD",
    });

    const deleteTarget = await executeCommand({
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "CREATE_FROM_INVENTORY",
      payload: createFromInventoryBody(randomUUID(), 8, [6]),
    });
    assert.deepEqual(await readInventoryQuantity(local, 6), {
      quantity: "0.000",
      availableQuantity: "0.000",
    });
    const deletePayload = deleteBody(randomUUID(), 8, deleteTarget.loadingOrderId);
    const deleted = await executeCommand({
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "DELETE",
      payload: deletePayload,
    });
    assert.equal(deleted.loadingOrderCommandType, "DELETE");
    assert.equal(deleted.status, "DELETED");
    assert.deepEqual(await readInventoryQuantity(local, 6), {
      quantity: "0.500",
      availableQuantity: "0.500",
    });
    const deleteRepeated = await executeCommand({
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "DELETE",
      payload: deletePayload,
    });
    assert.deepEqual(deleteRepeated, deleted);

    const deliveredTarget = await executeCommand({
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "CREATE_FROM_INVENTORY",
      payload: createFromInventoryBody(randomUUID(), 8, [7]),
    });
    await markLoadingOrderDelivered(local, deliveredTarget.loadingOrderId);
    await assertCommandError({
      LoadingOrderCommandError,
      executeLoadingOrderCommand,
      parseLoadingOrderCommandInput,
      commandType: "DELETE",
      payload: deleteBody(randomUUID(), 8, deliveredTarget.loadingOrderId),
      code: "INVALID_LOADING_ORDER_STATE",
    });

    const processingCount = await prisma.contractCommand.count({ where: { status: "PROCESSING" } });
    assert.equal(processingCount, 0);
    const commandCount = await prisma.contractCommand.count();
    const auditCount = await prisma.contractChangeAudit.count();
    assert.equal(commandCount, auditCount);
    assert.equal(commandCount, 5);

    console.log(
      JSON.stringify({
        ok: true,
        loadingOrderId: created.loadingOrderId,
        commandCount,
        auditCount,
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
