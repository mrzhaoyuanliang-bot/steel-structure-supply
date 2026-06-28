import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config({ path: ".env" });

const remoteUrl = String(process.env.DATABASE_URL || "");
if (!remoteUrl) throw new Error("DATABASE_URL 未配置");

const databaseName = `gxt_contract_command_${Date.now()}`;
const localServerUrl = "mysql://root@127.0.0.1:3306";
const localDatabaseUrl = `${localServerUrl}/${databaseName}`;
const tableNames = [
  "user",
  "user_feature_permission",
  "contract_orders",
  "contract_items",
  "contract_customer_profiles",
  "contract_write_controls",
  "contract_write_control_audits",
  "contract_commands",
  "contract_change_audits",
  "contract_daily_sequences",
];

function identity(requestId: string) {
  return {
    clientId: "management-system",
    keyId: "rehearsal",
    timestamp: Math.floor(Date.now() / 1000),
    requestId,
    employeeId: "employee-rehearsal",
    websiteUserId: 900001,
    dataScope: "self" as const,
  };
}

function draftBody(operationId: string, contractPrice = "3500.00") {
  return {
    operationId,
    managementCustomerId: "customer-rehearsal",
    source: {
      type: "MANUAL" as const,
      favoriteListId: null,
      favoriteListNameSnapshot: null,
      quoteGeneratedAt: null,
      quoteSource: "LOCAL_REHEARSAL",
      quoteParameterVersion: "v1",
    },
    customerSnapshot: {
      customerName: "隔离库测试客户",
      customerPhone: "13800000000",
      sellerName: "天津市钢信通商贸有限公司",
      buyerName: "隔离库测试客户",
      contactPerson: "测试联系人",
      contactPhone: "13800000000",
      signDate: "2026-06-21",
      signPlace: "天津",
      deliveryPlace: "隔离库",
    },
    commercialTerms: {
      priceMode: "TAX_INCLUDED" as const,
      taxRate: "0.13",
      paymentMode: "款到发货",
      remark: "隔离库演练",
      termsExtra: null,
    },
    items: [
      {
        sourceType: "MANUAL" as const,
        productName: "热轧卷板",
        spec: "1500*5.75",
        specDisplay: "1500*5.75",
        quantityText: "2.000吨",
        weight: "2.000",
        mappedPrice: "3400.00",
        contractPrice,
        amount: "0.01",
        sortOrder: 0,
      },
    ],
  };
}

async function cloneRequiredSchema(remote: mysql.Connection, local: mysql.Connection) {
  await local.query(
    `CREATE DATABASE \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await local.query(`USE \`${databaseName}\``);
  await local.query("SET FOREIGN_KEY_CHECKS = 0");

  for (const tableName of tableNames) {
    const [rows] = await remote.query<mysql.RowDataPacket[]>(`SHOW CREATE TABLE \`${tableName}\``);
    const createSql = String(rows[0]?.["Create Table"] || "");
    if (!createSql) throw new Error(`无法读取表结构: ${tableName}`);
    await local.query(createSql);
  }

  await local.query("SET FOREIGN_KEY_CHECKS = 1");
}

async function main() {
  const remote = await mysql.createConnection(remoteUrl);
  const local = await mysql.createConnection(localServerUrl);

  try {
    await cloneRequiredSchema(remote, local);
    await local.query(`USE \`${databaseName}\``);
    await local.query(
      `
        INSERT INTO user (id, phone, role, createdAt, updatedAt)
        VALUES (900001, '13900000001', 'user', NOW(3), NOW(3))
      `
    );
    await local.query(
      `
        INSERT INTO user_feature_permission
          (userId, featureKey, enabled, createdAt, updatedAt)
        VALUES (900001, 'customer_quote_list', 1, NOW(3), NOW(3))
      `
    );
    process.env.DATABASE_URL = localDatabaseUrl;
    const { prisma } = await import("../../src/lib/prisma");
    const { WebsiteContractWriteBlockedError, assertWebsiteContractWriteAllowed } =
      await import("../../src/lib/contract-write-access");
    const { createContract } = await import("../../src/lib/contracts");
    const { ContractCommandError, executeContractCommand, parseContractCommandInput } =
      await import("../../src/lib/internal-management-api/contract-commands");
    const { ContractWriteControlError, switchContractWriteOwner } =
      await import("../../src/lib/internal-management-api/contract-write-control");

    assert.equal(await assertWebsiteContractWriteAllowed(prisma, 900001), "WEBSITE");
    await assert.rejects(
      switchContractWriteOwner({
        websiteUserId: 900001,
        expectedVersion: 0,
        nextOwner: "MANAGEMENT",
        changedByEmployeeId: "employee-rehearsal",
        reason: "禁止直接迁移",
      }),
      (error) =>
        error instanceof ContractWriteControlError &&
        error.code === "INVALID_WRITE_OWNER_TRANSITION"
    );

    const frozenFirst = await switchContractWriteOwner({
      websiteUserId: 900001,
      expectedVersion: 0,
      nextOwner: "FROZEN",
      changedByEmployeeId: "employee-rehearsal",
      reason: "首次冻结验收",
    });
    assert.equal(frozenFirst.version, 1);
    await assert.rejects(
      assertWebsiteContractWriteAllowed(prisma, 900001),
      (error) => error instanceof WebsiteContractWriteBlockedError && error.owner === "FROZEN"
    );

    await assert.rejects(
      switchContractWriteOwner({
        websiteUserId: 900001,
        expectedVersion: 0,
        nextOwner: "WEBSITE",
        changedByEmployeeId: "employee-rehearsal",
        reason: "旧版本切换",
      }),
      (error) => error instanceof ContractWriteControlError && error.code === "VERSION_CONFLICT"
    );

    const websiteAgain = await switchContractWriteOwner({
      websiteUserId: 900001,
      expectedVersion: 1,
      nextOwner: "WEBSITE",
      changedByEmployeeId: "employee-rehearsal",
      reason: "回退网站验收",
    });
    assert.equal(websiteAgain.version, 2);
    assert.equal(await assertWebsiteContractWriteAllowed(prisma, 900001), "WEBSITE");

    const frozenSecond = await switchContractWriteOwner({
      websiteUserId: 900001,
      expectedVersion: 2,
      nextOwner: "FROZEN",
      changedByEmployeeId: "employee-rehearsal",
      reason: "迁移前冻结",
    });
    assert.equal(frozenSecond.version, 3);
    await assert.rejects(
      assertWebsiteContractWriteAllowed(prisma, 900001),
      (error) => error instanceof WebsiteContractWriteBlockedError && error.owner === "FROZEN"
    );

    const management = await switchContractWriteOwner({
      websiteUserId: 900001,
      expectedVersion: 3,
      nextOwner: "MANAGEMENT",
      changedByEmployeeId: "employee-rehearsal",
      reason: "隔离库命令验收",
    });
    assert.equal(management.version, 4);
    assert.equal(await prisma.contractWriteControlAudit.count(), 4);
    await assert.rejects(
      createContract(900001, {
        sourceType: "MANUAL",
        buyerName: "网站写入拒绝测试",
        status: "DRAFT",
        items: [
          {
            sourceType: "MANUAL",
            productName: "网站写入拒绝测试",
            weight: 1,
            contractPrice: 1,
            sortOrder: 0,
          },
        ],
      }),
      (error) => error instanceof WebsiteContractWriteBlockedError && error.owner === "MANAGEMENT"
    );
    assert.equal(await prisma.contractOrder.count(), 0);

    const createOperationId = randomUUID();
    const createPayload = draftBody(createOperationId);
    const createRawBody = JSON.stringify(createPayload);
    const createInput = parseContractCommandInput("CREATE", createPayload);
    const created = await executeContractCommand({
      commandType: "CREATE",
      identity: identity(randomUUID()),
      rawBody: createRawBody,
      input: createInput,
    });
    assert.equal(created.status, "DRAFT");
    assert.equal(created.version, 1);

    const repeated = await executeContractCommand({
      commandType: "CREATE",
      identity: identity(randomUUID()),
      rawBody: createRawBody,
      input: createInput,
    });
    assert.deepEqual(repeated, created);
    assert.equal(await prisma.contractOrder.count(), 1);

    const conflictingPayload = draftBody(createOperationId, "3600.00");
    await assert.rejects(
      executeContractCommand({
        commandType: "CREATE",
        identity: identity(randomUUID()),
        rawBody: JSON.stringify(conflictingPayload),
        input: parseContractCommandInput("CREATE", conflictingPayload),
      }),
      (error) => error instanceof ContractCommandError && error.code === "IDEMPOTENCY_CONFLICT"
    );

    const staleUpdatePayload = {
      ...draftBody(randomUUID(), "3550.00"),
      contractId: created.contractId,
      expectedVersion: 99,
    };
    await assert.rejects(
      executeContractCommand({
        commandType: "UPDATE_DRAFT",
        identity: identity(randomUUID()),
        rawBody: JSON.stringify(staleUpdatePayload),
        input: parseContractCommandInput("UPDATE_DRAFT", staleUpdatePayload),
      }),
      (error) => error instanceof ContractCommandError && error.code === "VERSION_CONFLICT"
    );

    const updatePayload = {
      ...draftBody(randomUUID(), "3550.00"),
      contractId: created.contractId,
      expectedVersion: created.version,
    };
    const updated = await executeContractCommand({
      commandType: "UPDATE_DRAFT",
      identity: identity(randomUUID()),
      rawBody: JSON.stringify(updatePayload),
      input: parseContractCommandInput("UPDATE_DRAFT", updatePayload),
    });
    assert.equal(updated.status, "DRAFT");
    assert.equal(updated.version, 2);

    const confirmPayload = {
      operationId: randomUUID(),
      contractId: created.contractId,
      expectedVersion: updated.version,
      reason: "隔离库确认验收",
    };
    const confirmed = await executeContractCommand({
      commandType: "CONFIRM",
      identity: identity(randomUUID()),
      rawBody: JSON.stringify(confirmPayload),
      input: parseContractCommandInput("CONFIRM", confirmPayload),
    });
    assert.equal(confirmed.status, "CONFIRMED");
    assert.equal(confirmed.version, 3);

    const repeatConfirmPayload = {
      operationId: randomUUID(),
      contractId: created.contractId,
      expectedVersion: confirmed.version,
    };
    await assert.rejects(
      executeContractCommand({
        commandType: "CONFIRM",
        identity: identity(randomUUID()),
        rawBody: JSON.stringify(repeatConfirmPayload),
        input: parseContractCommandInput("CONFIRM", repeatConfirmPayload),
      }),
      (error) => error instanceof ContractCommandError && error.code === "INVALID_CONTRACT_STATE"
    );

    const contract = await prisma.contractOrder.findUniqueOrThrow({
      where: { id: created.contractId },
      include: { items: true },
    });
    assert.equal(contract.status, "CONFIRMED");
    assert.equal(contract.isPriceLocked, true);
    assert.equal(contract.version, 3);
    assert.equal(contract.totalWeight?.toString(), "2");
    assert.equal(contract.totalAmount?.toString(), "7100");
    assert.equal(contract.items[0]?.amount?.toString(), "7100");
    assert.equal(await prisma.contractCommand.count(), 3);
    assert.equal(await prisma.contractChangeAudit.count(), 3);
    assert.equal(await prisma.contractDailySequence.count(), 1);

    console.log(
      JSON.stringify({
        ok: true,
        contractNo: contract.contractNo,
        version: contract.version,
        commandCount: 3,
        auditCount: 3,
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
