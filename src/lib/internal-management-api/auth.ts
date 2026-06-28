import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type InternalManagementScope = "self" | "all" | "system";

export type InternalManagementRequestIdentity = {
  clientId: string;
  keyId: string;
  timestamp: number;
  requestId: string;
  employeeId: string;
  websiteUserId: number;
  dataScope: InternalManagementScope;
};

type VerifyInput = {
  method: string;
  path: string;
  query: URLSearchParams;
  body?: string;
  headers: Headers;
  nowSeconds?: number;
};

type VerifyResult =
  | {
      ok: true;
      identity: InternalManagementRequestIdentity;
    }
  | {
      ok: false;
      status: 401 | 409 | 500;
      code: "INVALID_SIGNATURE" | "REPLAY_DETECTED" | "INTERNAL_ERROR";
      message: string;
      requestId: string | null;
    };

type InternalApiKey = {
  keyId: string;
  secret: string;
};

const ALLOWED_CLOCK_SKEW_SECONDS = 60;
const replayCache = new Map<string, number>();

function encodeQueryComponent(value: string) {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

export function canonicalizeInternalQuery(query = new URLSearchParams()) {
  return Array.from(query.entries())
    .sort(([leftKey, leftValue], [rightKey, rightValue]) => {
      const keyResult = leftKey.localeCompare(rightKey, "en");
      return keyResult || leftValue.localeCompare(rightValue, "en");
    })
    .map(([key, value]) => `${encodeQueryComponent(key)}=${encodeQueryComponent(value)}`)
    .join("&");
}

export function buildInternalCanonicalRequest(input: {
  method: string;
  path: string;
  query?: URLSearchParams;
  body?: string;
  timestamp: number;
  requestId: string;
  clientId: string;
  employeeId: string;
  websiteUserId: number;
  dataScope: InternalManagementScope;
}) {
  const bodyHash = createHash("sha256")
    .update(input.body ?? "")
    .digest("hex");

  return [
    input.method.toUpperCase(),
    input.path,
    canonicalizeInternalQuery(input.query),
    bodyHash,
    String(input.timestamp),
    input.requestId,
    input.clientId,
    input.employeeId,
    String(input.websiteUserId),
    input.dataScope,
  ].join("\n");
}

export function createInternalManagementSignature(
  input: Parameters<typeof buildInternalCanonicalRequest>[0],
  secret: string
) {
  return createHmac("sha256", secret).update(buildInternalCanonicalRequest(input)).digest("hex");
}

function readConfiguredKeys(): {
  clientId: string;
  keys: InternalApiKey[];
} | null {
  const clientId = String(process.env.MANAGEMENT_INTERNAL_API_CLIENT_ID || "").trim();
  const currentKeyId = String(process.env.MANAGEMENT_INTERNAL_API_KEY_ID || "").trim();
  const currentSecret = String(process.env.MANAGEMENT_INTERNAL_API_SECRET || "");
  const nextKeyId = String(process.env.MANAGEMENT_INTERNAL_API_NEXT_KEY_ID || "").trim();
  const nextSecret = String(process.env.MANAGEMENT_INTERNAL_API_NEXT_SECRET || "");

  if (!clientId || !currentKeyId || currentSecret.length < 32) return null;

  const keys: InternalApiKey[] = [{ keyId: currentKeyId, secret: currentSecret }];
  if (nextKeyId && nextSecret.length >= 32) {
    keys.push({ keyId: nextKeyId, secret: nextSecret });
  }

  return { clientId, keys };
}

function safeSignatureEqual(left: string, right: string) {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) return false;
  return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}

function clearExpiredReplayEntries(nowSeconds: number) {
  for (const [requestId, expiresAt] of replayCache) {
    if (expiresAt <= nowSeconds) replayCache.delete(requestId);
  }
}

function parseScope(value: string | null): InternalManagementScope | null {
  if (value === "self" || value === "all" || value === "system") return value;
  return null;
}

export function verifyInternalManagementRequest(input: VerifyInput): VerifyResult {
  const config = readConfiguredKeys();
  const requestId = input.headers.get("x-gxt-request-id")?.trim() || null;

  if (!config) {
    return {
      ok: false,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "内部接口服务凭证未配置",
      requestId,
    };
  }

  const clientId = input.headers.get("x-gxt-client-id")?.trim() || "";
  const keyId = input.headers.get("x-gxt-key-id")?.trim() || "";
  const timestamp = Number(input.headers.get("x-gxt-timestamp") || 0);
  const employeeId = input.headers.get("x-gxt-employee-id")?.trim() || "";
  const websiteUserId = Number(input.headers.get("x-gxt-website-user-id") || NaN);
  const dataScope = parseScope(input.headers.get("x-gxt-data-scope"));
  const receivedSignature = input.headers.get("x-gxt-signature")?.trim() || "";
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const selectedKey = config.keys.find((item) => item.keyId === keyId);

  if (
    clientId !== config.clientId ||
    !selectedKey ||
    !requestId ||
    !Number.isInteger(timestamp) ||
    Math.abs(nowSeconds - timestamp) > ALLOWED_CLOCK_SKEW_SECONDS ||
    !employeeId ||
    !Number.isInteger(websiteUserId) ||
    websiteUserId < 0 ||
    !dataScope
  ) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_SIGNATURE",
      message: "内部接口签名无效",
      requestId,
    };
  }

  const expectedSignature = createInternalManagementSignature(
    {
      method: input.method,
      path: input.path,
      query: input.query,
      body: input.body,
      timestamp,
      requestId,
      clientId,
      employeeId,
      websiteUserId,
      dataScope,
    },
    selectedKey.secret
  );

  if (!safeSignatureEqual(receivedSignature, expectedSignature)) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_SIGNATURE",
      message: "内部接口签名无效",
      requestId,
    };
  }

  clearExpiredReplayEntries(nowSeconds);
  if (replayCache.has(requestId)) {
    return {
      ok: false,
      status: 409,
      code: "REPLAY_DETECTED",
      message: "检测到重复请求",
      requestId,
    };
  }
  replayCache.set(requestId, nowSeconds + ALLOWED_CLOCK_SKEW_SECONDS);

  return {
    ok: true,
    identity: {
      clientId,
      keyId,
      timestamp,
      requestId,
      employeeId,
      websiteUserId,
      dataScope,
    },
  };
}

export function clearInternalManagementReplayCacheForTest() {
  replayCache.clear();
}
