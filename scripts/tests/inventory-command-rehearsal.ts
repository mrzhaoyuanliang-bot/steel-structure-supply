import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config({ path: ".env" });

const remoteUrl = String(process.env.DATABASE_URL || "");
if (!remoteUrl) throw new Error("DATABASE_URL 未配置");

const databaseName = `gxt_inventory_command_${Date.now()}`;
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

function identity(requestId: string) {
  return {
    clientId: "management-system",
    keyId: "rehearsal",
    timestamp: Math.floor(Date.now() / 1000),
    requestId,
    employeeId: "employee-inventory-rehearsal",
    websiteUserId: 920001,
    dataScope: "self" as const,
  };
}

function createFromHoldBody(operationId: string, expectedVersion: number, holdOrderId: number) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库库存入库验收",
    holdOrderId,
  };
}

function updateBody(
  operationId: string,
  expectedVersion: number,
  inventoryId: number,
  currentSpec: string,
  quantity: string
) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库库存编辑验收",
    inventoryId,
    currentSpec,
    quantity,
  };
}

function deleteBody(operationId: string, expectedVersion: number, inventoryId: number) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库库存删除验收",
    inventoryId,
  };
}

function convertBody(
  operationId: string,
  expectedVersion: number,
  inventoryId: number,
  targetSpec: string
) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库库存规格转换验收",
    inventoryId,
    targetSpec,
    convertQuantity: "0.200",
    lossQuantity: "0.050",
  };
}

function revertConversionBody(
  operationId: string,
  expectedVersion: number,
  inventoryId: number,
  conversionId: number
) {
  return {
    operationId,
    expectedVersion,
    reason: "隔离库撤销规格转换验收",
    inventoryId,
    conversionId,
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

async function seedHoldOrder(
  local: mysql.Connection,
  input: {
    id: number;
    itemId: number;
    itemKey: string;
    productName: string;
    spec: string;
    quantityTon: string;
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
        (?, 920001, 1, 'HT202607020001', '隔离库库存客户',
         '隔离库供应商', '隔离库仓库', 'ACTIVE', 1, '库存命令隔离测试', NOW(3), NOW(3))
    `,
    [input.id]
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
        (?, ?, NULL, ?, ?, ?, ?, ?, ?, NOW(3), NOW(3))
    `,
    [
      input.itemId,
      input.id,
      input.itemKey,
      input.productName,
      input.productName,
      input.spec,
      input.spec,
      input.quantityTon,
    ]
  );
}

async function seedBaseRows(local: mysql.Connection) {
  await local.query(
    `
      INSERT INTO user (id, phone, role, createdAt, updatedAt)
      VALUES (920001, '13920000001', 'user', NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO user_feature_permission
        (userId, featureKey, enabled, createdAt, updatedAt)
      VALUES
        (920001, 'favorites.hold_order', 1, NOW(3), NOW(3)),
        (920001, 'customer_quote_list', 1, NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO suppliers (id, name, createdAt, updatedAt)
      VALUES (920001, '隔离库供应商', NOW(3), NOW(3))
    `
  );
  await local.query(
    `
      INSERT INTO contract_write_controls
        (website_user_id, write_owner, version, reason, changed_by_employee_id, created_at, updated_at)
      VALUES
        (920001, 'MANAGEMENT', 4, '隔离库库存命令验收', 'employee-inventory-rehearsal', NOW(3), NOW(3))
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
          1, 'HT202607020001', 920001, 'MANUAL', '隔离库库存客户', 'CONFIRMED', 1,
          4.000, 14000.00, 3, NOW(3), 'employee-inventory-rehearsal', NOW(3), NOW(3)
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
        (1, 1, 'MANUAL', 'inventory-key-1', '热轧带钢', '355*2.5', '355*2.5',
         '1.000吨', 1.000, 3500.00, 3500.00, 0, NOW(3), NOW(3))
    `
  );

  await seedHoldOrder(local, {
    id: 1,
    itemId: 1,
    itemKey: "inventory-key-1",
    productName: "热轧带钢",
    spec: "355*2.5",
    quantityTon: "1.000",
  });
  await seedHoldOrder(local, {
    id: 2,
    itemId: 2,
    itemKey: "delete-key-1",
    productName: "镀锌带钢",
    spec: "450*3.0",
    quantityTon: "0.400",
  });
  await seedHoldOrder(local, {
    id: 3,
    itemId: 3,
    itemKey: "loading-block-key-1",
    productName: "方矩管",
    spec: "50*50*2.5",
    quantityTon: "0.300",
  });
  await seedHoldOrder(local, {
    id: 4,
    itemId: 4,
    itemKey: "purchase-block-key-1",
    productName: "槽钢",
    spec: "10#",
    quantityTon: "0.300",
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
    where: { websiteUserId: 920001 },
    data: { writeOwner, version },
  });
}

async function executeCommand(params: {
  executeInventoryCommand: typeof import("../../src/lib/internal-management-api/inventory-commands").executeInventoryCommand;
  parseInventoryCommandInput: typeof import("../../src/lib/internal-management-api/inventory-commands").parseInventoryCommandInput;
  commandType: "CREATE_FROM_HOLD" | "UPDATE" | "DELETE" | "CONVERT" | "REVERT_CONVERSION";
  payload: Record<string, unknown>;
}) {
  const rawBody = JSON.stringify(params.payload);
  return params.executeInventoryCommand({
    commandType: params.commandType,
    identity: identity(randomUUID()),
    rawBody,
    input: params.parseInventoryCommandInput(params.commandType, params.payload),
  });
}

async function assertCommandError(params: {
  InventoryCommandError: typeof import("../../src/lib/internal-management-api/inventory-commands").InventoryCommandError;
  executeInventoryCommand: typeof import("../../src/lib/internal-management-api/inventory-commands").executeInventoryCommand;
  parseInventoryCommandInput: typeof import("../../src/lib/internal-management-api/inventory-commands").parseInventoryCommandInput;
  commandType: "CREATE_FROM_HOLD" | "UPDATE" | "DELETE" | "CONVERT" | "REVERT_CONVERSION";
  payload: Record<string, unknown>;
  code: string;
}) {
  await assert.rejects(
    executeCommand({
      executeInventoryCommand: params.executeInventoryCommand,
      parseInventoryCommandInput: params.parseInventoryCommandInput,
      commandType: params.commandType,
      payload: params.payload,
    }),
    (error) => error instanceof params.InventoryCommandError && error.code === params.code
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
  InventoryCommandError: typeof import("../../src/lib/internal-management-api/inventory-commands").InventoryCommandError;
  executeInventoryCommand: typeof import("../../src/lib/internal-management-api/inventory-commands").executeInventoryCommand;
  parseInventoryCommandInput: typeof import("../../src/lib/internal-management-api/inventory-commands").parseInventoryCommandInput;
  writeOwner: "FROZEN" | "WEBSITE";
  version: number;
}) {
  await setWriteControl(params.prisma, params.writeOwner, params.version);
  await assertCommandError({
    InventoryCommandError: params.InventoryCommandError,
    executeInventoryCommand: params.executeInventoryCommand,
    parseInventoryCommandInput: params.parseInventoryCommandInput,
    commandType: "CREATE_FROM_HOLD",
    payload: createFromHoldBody(randomUUID(), params.version, 2),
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

async function main() {
  const remote = await mysql.createConnection(remoteUrl);
  const local = await mysql.createConnection(localServerUrl);

  try {
    await cloneRequiredSchema(remote, local);
    await local.query(`USE \`${databaseName}\``);
    await seedBaseRows(local);
    process.env.DATABASE_URL = localDatabaseUrl;

    const { prisma } = await import("../../src/lib/prisma");
    const { InventoryCommandError, executeInventoryCommand, parseInventoryCommandInput } =
      await import("../../src/lib/internal-management-api/inventory-commands");

    const createPayload = createFromHoldBody(randomUUID(), 4, 1);
    const created = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "CREATE_FROM_HOLD",
      payload: createPayload,
    });
    assert.equal(created.inventoryCommandType, "CREATE_FROM_HOLD");
    assert.equal(created.contractId, 1);
    assert.equal(created.holdOrderId, 1);
    assert.equal(created.inventory?.quantity, "1.000");
    assert.equal(created.writeControlVersion, 4);

    const createRepeated = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "CREATE_FROM_HOLD",
      payload: createPayload,
    });
    assert.deepEqual(createRepeated, created);
    assert.equal(await prisma.inventory.count(), 1);

    await assertCommandError({
      InventoryCommandError,
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "CREATE_FROM_HOLD",
      payload: createFromHoldBody(randomUUID(), 3, 1),
      code: "VERSION_CONFLICT",
    });

    await assertWriteOwnerRejected({
      prisma,
      InventoryCommandError,
      executeInventoryCommand,
      parseInventoryCommandInput,
      writeOwner: "FROZEN",
      version: 5,
    });
    await assertWriteOwnerRejected({
      prisma,
      InventoryCommandError,
      executeInventoryCommand,
      parseInventoryCommandInput,
      writeOwner: "WEBSITE",
      version: 6,
    });
    await setWriteControl(prisma, "MANAGEMENT", 8);

    const updatePayload = updateBody(randomUUID(), 8, created.inventoryId, "355*2.0", "0.800");
    const updated = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "UPDATE",
      payload: updatePayload,
    });
    assert.equal(updated.inventoryCommandType, "UPDATE");
    assert.equal(updated.inventory?.currentSpec, "355*2.0");
    assert.equal(updated.inventory?.quantity, "0.800");
    const updateRepeated = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "UPDATE",
      payload: updatePayload,
    });
    assert.deepEqual(updateRepeated, updated);

    const convertPayload = convertBody(randomUUID(), 8, created.inventoryId, "355*1.5");
    const converted = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "CONVERT",
      payload: convertPayload,
    });
    assert.equal(converted.inventoryCommandType, "CONVERT");
    assert.equal(converted.inventory?.currentSpec, "355*1.5");
    assert.equal(converted.inventory?.quantity, "0.150");
    assert.deepEqual(await readInventoryQuantity(local, created.inventoryId), {
      quantity: "0.600",
      availableQuantity: "0.600",
    });

    const [conversionRows] = await local.query<mysql.RowDataPacket[]>(
      `SELECT id FROM inventory_conversions WHERE from_inventory_id = ? ORDER BY id DESC LIMIT 1`,
      [created.inventoryId]
    );
    const conversionId = Number(conversionRows[0]?.id || 0);
    assert.ok(conversionId > 0);

    const revertPayload = revertConversionBody(randomUUID(), 8, created.inventoryId, conversionId);
    const reverted = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "REVERT_CONVERSION",
      payload: revertPayload,
    });
    assert.equal(reverted.inventoryCommandType, "REVERT_CONVERSION");
    assert.equal(reverted.inventoryId, created.inventoryId);
    assert.equal(reverted.inventory?.quantity, "0.800");
    assert.equal(await prisma.inventoryConversion.count(), 0);

    const deleteTarget = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "CREATE_FROM_HOLD",
      payload: createFromHoldBody(randomUUID(), 8, 2),
    });
    const deletePayload = deleteBody(randomUUID(), 8, deleteTarget.inventoryId);
    const deleted = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "DELETE",
      payload: deletePayload,
    });
    assert.equal(deleted.inventoryCommandType, "DELETE");
    assert.equal(deleted.status, "DELETED");
    assert.equal(
      await prisma.inventory.findUnique({ where: { id: deleteTarget.inventoryId } }),
      null
    );
    const deleteRepeated = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "DELETE",
      payload: deletePayload,
    });
    assert.deepEqual(deleteRepeated, deleted);

    const loadingBlocked = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "CREATE_FROM_HOLD",
      payload: createFromHoldBody(randomUUID(), 8, 3),
    });
    await local.query(
      `
        INSERT INTO loading_orders
          (id, userId, holdOrderId, contract_order_id, contract_no_snapshot, buyer_name_snapshot, factoryName, itemCount, createdAt, updatedAt)
        VALUES
          (800001, 920001, 3, 1, 'HT202607020001', '隔离库库存客户', '隔离库仓库', 1, NOW(3), NOW(3))
      `
    );
    await local.query(
      `
        INSERT INTO loading_order_items
          (
            id, loadingOrderId, \`key\`, source_inventory_id, hold_order_item_id, source_item_key,
            productNameSnapshot, specSnapshot, quantityTon, createdAt, updatedAt
          )
        VALUES
          (800001, 800001, 'loading-block-key-1', ?, 3, 'loading-block-key-1',
           '方矩管', '50*50*2.5', 0.100, NOW(3), NOW(3))
      `,
      [loadingBlocked.inventoryId]
    );
    await assertCommandError({
      InventoryCommandError,
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "DELETE",
      payload: deleteBody(randomUUID(), 8, loadingBlocked.inventoryId),
      code: "INVALID_INVENTORY_STATE",
    });

    const purchaseBlocked = await executeCommand({
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "CREATE_FROM_HOLD",
      payload: createFromHoldBody(randomUUID(), 8, 4),
    });
    await local.query(
      `
        INSERT INTO purchase_orders
          (
            id, purchase_no, supplier_id, user_id, contract_id, hold_order_id, inventory_id,
            supplier_name_snapshot, product_name, spec, qty, weight, unit, status, created_at, updated_at
          )
        VALUES
          (
            800001, 'PO202607020001', 920001, 920001, 1, 4, ?,
            '隔离库供应商', '槽钢', '10#', 0.300, 0.300, '吨', 'DRAFT', NOW(3), NOW(3)
          )
      `,
      [purchaseBlocked.inventoryId]
    );
    await assertCommandError({
      InventoryCommandError,
      executeInventoryCommand,
      parseInventoryCommandInput,
      commandType: "DELETE",
      payload: deleteBody(randomUUID(), 8, purchaseBlocked.inventoryId),
      code: "INVALID_INVENTORY_STATE",
    });

    const processingCount = await prisma.contractCommand.count({ where: { status: "PROCESSING" } });
    assert.equal(processingCount, 0);
    const commandCount = await prisma.contractCommand.count();
    const auditCount = await prisma.contractChangeAudit.count();
    assert.equal(commandCount, auditCount);
    assert.equal(commandCount, 8);

    console.log(
      JSON.stringify({
        ok: true,
        inventoryId: created.inventoryId,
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
