import assert from "node:assert/strict";
import test, { after, beforeEach } from "node:test";
import {
  buildInternalCanonicalRequest,
  canonicalizeInternalQuery,
  clearInternalManagementReplayCacheForTest,
  createInternalManagementSignature,
  verifyInternalManagementRequest,
} from "../../src/lib/internal-management-api/auth";
import { serializeContractWriteAccess } from "../../src/lib/internal-management-api/contract-write-access";
import {
  ContractCommandError,
  hashContractCommandBody,
  parseContractCommandInput,
} from "../../src/lib/internal-management-api/contract-commands";

const ORIGINAL_ENV = { ...process.env };

function configureEnv() {
  process.env.MANAGEMENT_INTERNAL_API_CLIENT_ID = "management-system";
  process.env.MANAGEMENT_INTERNAL_API_KEY_ID = "test-v1";
  process.env.MANAGEMENT_INTERNAL_API_SECRET = "abcdef0123456789abcdef0123456789";
  process.env.MANAGEMENT_INTERNAL_API_NEXT_KEY_ID = "";
  process.env.MANAGEMENT_INTERNAL_API_NEXT_SECRET = "";
}

function buildHeaders(requestId: string, nowSeconds: number) {
  const path = "/api/internal/management/v1/health";
  const signature = createInternalManagementSignature(
    {
      method: "GET",
      path,
      timestamp: nowSeconds,
      requestId,
      clientId: "management-system",
      employeeId: "system",
      websiteUserId: 0,
      dataScope: "system",
    },
    process.env.MANAGEMENT_INTERNAL_API_SECRET || ""
  );

  return new Headers({
    "X-GXT-Client-Id": "management-system",
    "X-GXT-Key-Id": "test-v1",
    "X-GXT-Timestamp": String(nowSeconds),
    "X-GXT-Request-Id": requestId,
    "X-GXT-Employee-Id": "system",
    "X-GXT-Website-User-Id": "0",
    "X-GXT-Data-Scope": "system",
    "X-GXT-Signature": signature,
  });
}

beforeEach(() => {
  configureEnv();
  clearInternalManagementReplayCacheForTest();
});

after(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key];
  }
  Object.assign(process.env, ORIGINAL_ENV);
});

test("查询参数按契约稳定排序和编码", () => {
  const query = new URLSearchParams();
  query.append("status", "CONFIRMED");
  query.append("keyword", "天津 钢材");
  query.append("page", "1");

  assert.equal(
    canonicalizeInternalQuery(query),
    "keyword=%E5%A4%A9%E6%B4%A5%20%E9%92%A2%E6%9D%90&page=1&status=CONFIRMED"
  );
});

test("Canonical Request 字段顺序与经营系统一致", () => {
  const canonical = buildInternalCanonicalRequest({
    method: "GET",
    path: "/api/internal/management/v1/health",
    timestamp: 1781937000,
    requestId: "request-001",
    clientId: "management-system",
    employeeId: "system",
    websiteUserId: 0,
    dataScope: "system",
  });

  assert.deepEqual(canonical.split("\n"), [
    "GET",
    "/api/internal/management/v1/health",
    "",
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "1781937000",
    "request-001",
    "management-system",
    "system",
    "0",
    "system",
  ]);
});

test("有效签名通过，重复 requestId 被拒绝", () => {
  const nowSeconds = 1781937000;
  const headers = buildHeaders("request-replay-001", nowSeconds);
  const input = {
    method: "GET",
    path: "/api/internal/management/v1/health",
    query: new URLSearchParams(),
    headers,
    nowSeconds,
  };

  const first = verifyInternalManagementRequest(input);
  const second = verifyInternalManagementRequest(input);

  assert.equal(first.ok, true);
  assert.deepEqual(second, {
    ok: false,
    status: 409,
    code: "REPLAY_DETECTED",
    message: "检测到重复请求",
    requestId: "request-replay-001",
  });
});

test("过期时间戳和错误签名被拒绝", () => {
  const timestamp = 1781937000;
  const expired = verifyInternalManagementRequest({
    method: "GET",
    path: "/api/internal/management/v1/health",
    query: new URLSearchParams(),
    headers: buildHeaders("request-expired-001", timestamp),
    nowSeconds: timestamp + 61,
  });

  const wrongHeaders = buildHeaders("request-wrong-signature-001", timestamp);
  wrongHeaders.set("X-GXT-Signature", "0".repeat(64));
  const wrongSignature = verifyInternalManagementRequest({
    method: "GET",
    path: "/api/internal/management/v1/health",
    query: new URLSearchParams(),
    headers: wrongHeaders,
    nowSeconds: timestamp,
  });

  assert.equal(expired.ok, false);
  assert.equal("code" in expired ? expired.code : null, "INVALID_SIGNATURE");
  assert.equal(wrongSignature.ok, false);
  assert.equal("code" in wrongSignature ? wrongSignature.code : null, "INVALID_SIGNATURE");
});

test("未配置写入控制时按数据库规则返回 WEBSITE", () => {
  assert.deepEqual(serializeContractWriteAccess(12, null), {
    websiteUserId: 12,
    writeOwner: "WEBSITE",
    configured: false,
    version: null,
    reason: null,
    changedByEmployeeId: null,
    updatedAt: null,
  });
});

test("已配置写入控制时返回真实所有者和版本", () => {
  const result = serializeContractWriteAccess(12, {
    websiteUserId: 12,
    writeOwner: "MANAGEMENT",
    version: 3,
    reason: "迁移测试账号",
    changedByEmployeeId: "employee-001",
    updatedAt: new Date("2026-06-21T08:30:00.000Z"),
  });

  assert.deepEqual(result, {
    websiteUserId: 12,
    writeOwner: "MANAGEMENT",
    configured: true,
    version: 3,
    reason: "迁移测试账号",
    changedByEmployeeId: "employee-001",
    updatedAt: "2026-06-21T16:30:00.000+08:00",
  });
});

test("合同命令请求体摘要稳定且区分不同请求", () => {
  const first = '{"operationId":"00000000-0000-4000-8000-000000000001"}';
  const second = '{"operationId":"00000000-0000-4000-8000-000000000002"}';
  assert.equal(hashContractCommandBody(first), hashContractCommandBody(first));
  assert.notEqual(hashContractCommandBody(first), hashContractCommandBody(second));
});

test("创建草稿命令只接受十进制字符串和有效 UUID", () => {
  const valid = {
    operationId: "00000000-0000-4000-8000-000000000001",
    managementCustomerId: "customer-001",
    source: { type: "MANUAL" },
    customerSnapshot: { buyerName: "测试客户" },
    commercialTerms: { priceMode: "TAX_INCLUDED", taxRate: "0.13" },
    items: [
      {
        productName: "热轧卷板",
        weight: "1.250",
        contractPrice: "3500.00",
        sortOrder: 0,
      },
    ],
  };

  assert.equal(parseContractCommandInput("CREATE", valid).operationId, valid.operationId);
  assert.throws(
    () =>
      parseContractCommandInput("CREATE", {
        ...valid,
        commercialTerms: { taxRate: 0.13 },
      }),
    (error) => error instanceof ContractCommandError && error.code === "INVALID_REQUEST"
  );
});
