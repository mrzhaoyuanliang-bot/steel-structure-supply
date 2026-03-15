// src/lib/sales/favoritePriceAlert.ts
import crypto from "crypto";
import { prisma } from "../prisma";

const FAVORITE_PRICE_ALERT_LOCK = "favorite_price_alert_dispatch";

type FlatQuote = {
  key: string;
  productType: string;
  spec: string;
  thickness: string | null;
  material: string | null;
  priceTax: number | null;
  priceNet: number | null;
  unit: string | null;
  warehouseName: string | null;
  updatedAt: Date;
};

function aliEncode(str: string) {
  return encodeURIComponent(str)
    .replace(/\!/g, "%21")
    .replace(/\'/g, "%27")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29")
    .replace(/\*/g, "%2A");
}

function signString(stringToSign: string, secret: string) {
  return crypto
    .createHmac("sha1", secret + "&")
    .update(stringToSign)
    .digest("base64");
}

type SmsParams = {
  product: string;
  spec: string;
  tax: string;
  net: string;
  wh: string;
};

function clipText(value: string, max = 20) {
  const s = String(value || "").trim();
  if (s.length <= max) return s;
  return s.slice(0, max);
}

function specContainsThickness(specRaw: string, thicknessRaw: string) {
  const spec = String(specRaw || "").replace(/[×xX]/g, "*").replace(/\s+/g, "");
  const t = String(thicknessRaw || "").trim();
  if (!spec || !t) return false;
  const tNum = Number(t);
  const nums = spec.match(/[0-9]+(?:\.[0-9]+)?/g) || [];
  if (!Number.isFinite(tNum) || nums.length === 0) return false;
  return nums.some((n) => Math.abs(Number(n) - tNum) < 1e-6);
}

function buildSmsSpec(specRaw: string, thicknessRaw?: string | null, maxLen: number = 20) {
  const spec = String(specRaw || "").trim();
  const t = String(thicknessRaw || "").trim();
  const baseSpec = (() => {
    if (!t) return spec || "标准规格";
    if (!spec || spec === "标准规格") return t;
    if (specContainsThickness(spec, t)) return spec;
    return `${spec.replace(/[×xX]/g, "*")}*${t}`;
  })();
  if (baseSpec.length <= maxLen) return baseSpec;
  return baseSpec.slice(0, Math.max(0, maxLen));
}

function buildSmsProduct(
  productName: string,
  specRaw: string,
  thicknessRaw?: string | null,
  maxLen: number = 20
) {
  const name = String(productName || "").trim() || "钢材";
  const spec = buildSmsSpec(specRaw, thicknessRaw, maxLen);
  const combined = spec ? `${name} ${spec}` : name;
  if (combined.length <= maxLen) return combined;
  if (name.length <= maxLen) return name;
  return name.slice(0, Math.max(0, maxLen));
}

function buildSmsTax(priceTax?: number | null, unit?: string | null, materialRaw?: string | null) {
  const unitText = unit || "吨";
  const priceText = priceTax != null ? `${Math.round(priceTax)}元/${unitText}` : "暂无";
  const material = String(materialRaw || "").trim();
  if (!material) return priceText;
  const withMaterial = `${priceText} ${material}`;
  return withMaterial.length <= 20 ? withMaterial : priceText;
}

type SmsReceipt = {
  phone: string;
  signName: string;
  templateCode: string;
  requestId?: string;
  bizId?: string;
  code?: string;
  message?: string;
};

async function sendAliyunSMS(phone: string, params: SmsParams): Promise<SmsReceipt> {
  const accessKeyId = process.env.ALIYUN_ACCESS_KEY!;
  const accessKeySecret = process.env.ALIYUN_ACCESS_SECRET!;
  const signName = process.env.ALIYUN_SMS_SIGN!;
  const templateCode =
    process.env.ALIYUN_SMS_TEMPLATE_PRICE || process.env.ALIYUN_SMS_TEMPLATE!;

  if (!process.env.ALIYUN_SMS_TEMPLATE_PRICE) {
    throw new Error("未配置 ALIYUN_SMS_TEMPLATE_PRICE（价格通知模板）");
  }

  const signParams: Record<string, string> = {
    Format: "JSON",
    Version: "2017-05-25",
    AccessKeyId: accessKeyId,
    SignatureMethod: "HMAC-SHA1",
    Timestamp: new Date().toISOString(),
    SignatureVersion: "1.0",
    SignatureNonce: crypto.randomUUID(),
    Action: "SendSms",
    RegionId: "cn-hangzhou",
    PhoneNumbers: phone,
    SignName: signName,
    TemplateCode: templateCode,
    TemplateParam: JSON.stringify({
      product: clipText(params.product, 20),
      spec: clipText(params.spec, 20),
      tax: clipText(params.tax, 20),
      net: clipText(params.net, 20),
      wh: clipText(params.wh, 20),
    }),
  };

  const sortedQuery = Object.keys(signParams)
    .sort()
    .map((key) => `${aliEncode(key)}=${aliEncode(signParams[key])}`)
    .join("&");

  const stringToSign = `POST&${aliEncode("/")}&${aliEncode(sortedQuery)}`;
  const signature = signString(stringToSign, accessKeySecret);
  const finalBody = `Signature=${aliEncode(signature)}&${sortedQuery}`;

  const response = await fetch("https://dysmsapi.aliyuncs.com/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: finalBody,
  });

  const result = await response.json();
  if (result.Code !== "OK") {
    throw new Error(result.Message || "短信发送失败");
  }
  return {
    phone,
    signName,
    templateCode,
    requestId: result.RequestId,
    bizId: result.BizId,
    code: result.Code,
    message: result.Message,
  };
}

function buildSmsParams(input: {
  productName: string;
  spec: string;
  priceTax?: number | null;
  priceNet?: number | null;
  unit?: string | null;
  warehouseName?: string | null;
  thickness?: string | null;
  material?: string | null;
}): SmsParams {
  const unit = input.unit || "吨";
  const tax = buildSmsTax(input.priceTax, unit, input.material);
  const net = input.priceNet != null ? `${Math.round(input.priceNet)}元/${unit}` : "暂无";
  return {
    product: buildSmsProduct(input.productName, input.spec, input.thickness, 20),
    spec: buildSmsSpec(input.spec, input.thickness, 20),
    tax,
    net,
    wh: clipText(input.warehouseName || "默认仓", 20),
  };
}

function isPriceChanged(a?: number | null, b?: number | null) {
  if (a == null && b == null) return false;
  if (a == null || b == null) return true;
  return Math.round(a) !== Math.round(b);
}

async function acquireDispatchLock() {
  const rows = await prisma.$queryRawUnsafe<Array<{ locked: number | bigint | null }>>(
    `SELECT GET_LOCK('${FAVORITE_PRICE_ALERT_LOCK}', 0) AS locked`
  );
  const locked = Number(rows?.[0]?.locked ?? 0);
  return locked === 1;
}

async function releaseDispatchLock() {
  try {
    await prisma.$queryRawUnsafe(
      `SELECT RELEASE_LOCK('${FAVORITE_PRICE_ALERT_LOCK}') AS released`
    );
  } catch (error) {
    console.error("❌ 收藏价格短信释放锁失败:", error);
  }
}

export async function runFavoritePriceAlert() {
  const locked = await acquireDispatchLock();
  if (!locked) {
    return { ok: true, total: 0, sent: 0, skipped: "dispatch_locked" };
  }

  try {
    const users = await prisma.user.findMany({
      where: { phone: { not: null } },
      select: { id: true, phone: true },
    });
    if (users.length === 0) return { ok: true, total: 0, sent: 0 };

    const userIds = users.map((u) => String(u.id));
    const favorites = await prisma.favorite.findMany({
      where: { userId: { in: userIds } },
      select: {
        userId: true,
        key: true,
        product: { select: { name: true } },
      },
    });
    if (favorites.length === 0) return { ok: true, total: 0, sent: 0 };

    const keys = Array.from(
      new Set(favorites.map((f) => String(f.key || "").trim()).filter(Boolean))
    );

    const flatRows = await prisma.productpriceflat.findMany({
      where: { key: { in: keys } },
      select: {
        key: true,
        productType: true,
        spec: true,
        thickness: true,
        material: true,
        priceTax: true,
        priceNet: true,
        unit: true,
        warehouseName: true,
        updatedAt: true,
      },
    });
    const flatBest = new Map<string, FlatQuote>();
    for (const r of flatRows) {
      const k = String(r?.key || "").trim();
      if (!k) continue;
      const prev = flatBest.get(k);
      if (!prev || Number(r.priceTax || 0) < Number(prev.priceTax || 0)) {
        flatBest.set(k, r as FlatQuote);
      }
    }

    const alerts = await prisma.favorite_price_alert.findMany({
      where: { userId: { in: userIds } },
    });
    const alertMap = new Map<string, typeof alerts[number]>();
    for (const a of alerts) {
      alertMap.set(`${a.userId}:${a.key}`, a);
    }

    let sent = 0;
    const sentPhones: string[] = [];
    const receipts: SmsReceipt[] = [];
    const phoneByUserId = new Map(users.map((u) => [String(u.id), u.phone || null]));
    const favoritesByUser = new Map<string, typeof favorites>();
    for (const fav of favorites) {
      const userId = String(fav.userId);
      const list = favoritesByUser.get(userId) || [];
      list.push(fav);
      favoritesByUser.set(userId, list);
    }

    for (const [userId, userFavorites] of favoritesByUser.entries()) {
      const phone = phoneByUserId.get(userId);
      if (!phone) continue;

      const changedFavorites = userFavorites
        .map((fav) => {
          const key = String(fav.key || "").trim();
          if (!key) return null;
          const best = flatBest.get(key);
          if (!best) return null;

          const prev = alertMap.get(`${userId}:${key}`);
          const changed =
            !prev ||
            isPriceChanged(prev.lastTax, best.priceTax) ||
            isPriceChanged(prev.lastNet, best.priceNet);

          if (!changed) return null;
          return { fav, key, best };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (!changedFavorites.length) continue;

      const firstChanged = changedFavorites[0];
      const productName = firstChanged.fav.product?.name || "钢材";
      const smsParams = buildSmsParams({
        productName,
        spec: firstChanged.best.spec,
        thickness: firstChanged.best.thickness,
        material: firstChanged.best.material,
        priceTax: firstChanged.best.priceTax,
        priceNet: firstChanged.best.priceNet,
        unit: firstChanged.best.unit || "吨",
        warehouseName: firstChanged.best.warehouseName,
      });

      const receipt = await sendAliyunSMS(phone, smsParams);
      sent += 1;
      sentPhones.push(phone);
      receipts.push(receipt);

      const sentAt = new Date();
      await Promise.all(
        changedFavorites.map(({ key, best }) =>
          prisma.favorite_price_alert.upsert({
            where: { userId_key: { userId, key } },
            update: {
              lastTax: best.priceTax,
              lastNet: best.priceNet,
              lastSentAt: sentAt,
            },
            create: {
              userId,
              key,
              lastTax: best.priceTax,
              lastNet: best.priceNet,
              lastSentAt: sentAt,
            },
          })
        )
      );
    }

    return { ok: true, total: favorites.length, sent, phones: sentPhones, receipts };
  } finally {
    await releaseDispatchLock();
  }
}
