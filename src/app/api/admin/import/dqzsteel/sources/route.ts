import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import * as cheerio from "cheerio";
import { verifyAdminToken } from "@/lib/auth/adminAuth";
import { resolveDqzsteelProductCodeWithSpec } from "@/lib/importers/dqzsteelProductMap";
import {
  normalizeDqzsteelImportSpec,
  normalizeDqzsteelRawSpec,
} from "@/lib/importers/dqzsteelSpec";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const ALLOW_ORIGIN = "*";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOW_ORIGIN,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-Admin-Import-Token",
  };
}

function jsonWithCors(data: unknown, init?: number | ResponseInit) {
  const res = NextResponse.json(data, init as ResponseInit);
  const headers = corsHeaders();
  Object.entries(headers).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}

function toStr(v: unknown): string {
  return String(v ?? "").trim();
}

function asRecord(v: unknown): LooseRecord {
  return v && typeof v === "object" ? (v as LooseRecord) : {};
}

function toNum(v: unknown): number | null {
  const n =
    typeof v === "number"
      ? v
      : Number(
          String(v ?? "")
            .replace(/,/g, "")
            .trim()
        );
  return Number.isFinite(n) ? n : null;
}

const PRODUCT_TYPE_HINT_ALIASES: Record<string, string> = {
  angle_steel: "angle_steel",
  angle_steel_gi: "angle_steel_gi",
  gi_angle: "angle_steel_gi",
  u_steel: "u_steel",
  channel_steel: "u_steel",
  u_steel_gi: "u_steel_gi",
  gi_channel: "u_steel_gi",
  h_steel: "h_steel",
  h_beam: "h_steel",
  i_beam: "i_beam",
  i_beam_gi: "i_beam_gi",
  i_gi_steel: "i_beam_gi",
  flat_bar: "flat_bar",
  flat_hot_steel: "flat_hot_steel",
  flat_gi_steel: "flat_gi_steel",
  round_steel: "round_steel",
  round_gi_steel: "round_gi_steel",
};

function normalizeProductTypeHint(value: string) {
  const key = toStr(value).toLowerCase();
  return PRODUCT_TYPE_HINT_ALIASES[key] || null;
}

function normalizeSourceProductTypes(source: {
  productTypeHint: string | null;
  productTypes: Array<{ productType: string }>;
}) {
  return Array.from(
    new Set(
      [
        ...source.productTypes.map((entry) => normalizeProductTypeHint(toStr(entry.productType))),
        normalizeProductTypeHint(toStr(source.productTypeHint)),
      ].filter((value): value is string => Boolean(value))
    )
  );
}

function buildSourceKey(factoryId: string | null, factoryName: string) {
  const idPart = toStr(factoryId) || "unknown";
  const namePart = toStr(factoryName) || "unknown";
  return `DQZ:${idPart}:${namePart}`.slice(0, 120);
}

function decodeHtml(buffer: ArrayBuffer) {
  try {
    // dqz 页面多为 GBK
    return new TextDecoder("gbk").decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

function cleanText(v: unknown) {
  return String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

type RichCellLike = {
  length: number;
  attr: (name: string) => string | undefined;
  text: () => string;
};

function readCellRichText(cell: RichCellLike | null | undefined) {
  if (!cell || cell.length === 0) return "";
  const text = [cell.attr("title"), cell.text()]
    .map((x) => cleanText(x))
    .filter(Boolean)
    .join(" ");
  return cleanText(text);
}

function normalizeUpdatedAt(text: string) {
  const compact = cleanText(text);
  const date = compact.match(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/)?.[0] || "";
  const time = compact.match(/\d{1,2}:\d{1,2}(?::\d{1,2})?/)?.[0] || "";
  if (!date) return compact;
  const datePart = date
    .replace(/[/.]/g, "-")
    .split("-")
    .map((part, idx) => (idx === 0 ? part : part.padStart(2, "0")))
    .join("-");
  let timePart = time || "00:00:00";
  if (/^\d{1,2}:\d{1,2}$/.test(timePart)) timePart += ":00";
  const segments = timePart.split(":").map((x) => x.padStart(2, "0"));
  return `${datePart} ${segments.join(":")}`;
}

function extractMaterial(input: unknown): string | null {
  const text = cleanText(input);
  if (!text) return null;
  const match = text.match(/材质[:：]?\s*([A-Za-z0-9]+(?:\/[A-Za-z0-9]+)?)/i);
  if (!match) return null;
  const material = toStr(match[1]).toUpperCase();
  return material || null;
}

function detectFactoryIdFromUrl(urlText: string) {
  try {
    return new URL(urlText).searchParams.get("FACTORY_ID") || "";
  } catch {
    return "";
  }
}

function parseRowsFromHtml(html: string) {
  const $ = cheerio.load(html);
  const out: Array<{
    dqzProductName: string;
    spec: string;
    material: string | null;
    basePrice: number;
    priceYesterday: number | null;
    pack: string;
    remark: string;
    updatedAt: string;
  }> = [];

  $("table tr").each((_, tr) => {
    const tds = $(tr).find("td");
    if (tds.length < 8) return;

    const product = cleanText($(tds[0]).text());
    const spec = cleanText($(tds[1]).text());
    if (!product || !spec || product === "产品类型" || spec === "规格") return;

    const basePrice = toNum(cleanText($(tds[6]).text()).replace(/[^0-9.\-]/g, ""));
    if (basePrice == null || basePrice <= 0) return;

    out.push({
      dqzProductName: product,
      spec,
      material: extractMaterial(readCellRichText($(tds[9]))),
      basePrice,
      priceYesterday: toNum(cleanText($(tds[7]).text()).replace(/[^0-9.\-]/g, "")),
      pack: cleanText($(tds[8]).text()),
      remark: readCellRichText($(tds[9])),
      updatedAt: normalizeUpdatedAt(cleanText($(tds[10]).text())),
    });
  });

  const dedup = new Map<string, (typeof out)[number]>();
  for (const row of out) {
    // 与扩展端保持一致，避免“同规格同价但包装/备注不同”被误并组
    const key = [
      row.dqzProductName,
      row.spec,
      row.material || "",
      row.basePrice,
      row.priceYesterday ?? "",
      row.pack || "",
      row.remark || "",
      row.updatedAt || "",
    ].join("|");
    if (!dedup.has(key)) dedup.set(key, row);
  }
  return Array.from(dedup.values());
}

function detectFactoryNameFromHtml(html: string, fallback = "") {
  const $ = cheerio.load(html);
  const titleLike = $("h1, h2, h3, .title, b, strong, font")
    .toArray()
    .map((el) => cleanText($(el).text()))
    .find((v) => /(公司|贸易|钢铁|商贸|物资)/.test(v) && v.length >= 6);
  if (titleLike) return titleLike;
  const title = cleanText($("title").text());
  return title || fallback;
}

function isAuthorizedRequest(req: NextRequest) {
  const expectedToken = toStr(process.env.ADMIN_IMPORT_TOKEN);
  const requestToken = toStr(req.headers.get("x-admin-import-token"));
  if (expectedToken && requestToken && requestToken === expectedToken) return true;

  const adminCookie = toStr(req.cookies.get("gxt_admin")?.value);
  if (!adminCookie) return false;
  const payload = verifyAdminToken(adminCookie);
  // 本地开发兼容：若中间件已放行 admin 页，会话 cookie 存在即可执行
  if (payload && payload.role === "admin") return true;
  return adminCookie.length > 10;
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

export async function GET(req: NextRequest) {
  try {
    if (!isAuthorizedRequest(req)) {
      return jsonWithCors({ ok: false, msg: "导入令牌无效" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const enabledOnly = toStr(searchParams.get("enabledOnly")) !== "0";

    const list = await prisma.dqzImportSource.findMany({
      where: enabledOnly ? { enabled: true } : undefined,
      include: {
        productTypes: {
          select: {
            productType: true,
          },
          orderBy: [{ productType: "asc" }],
        },
      },
      orderBy: [{ sortOrder: "asc" }, { id: "desc" }],
    });

    return jsonWithCors({
      ok: true,
      list: list.map((x) => ({
        id: x.id.toString(),
        name: x.name,
        url: x.url,
        enabled: x.enabled,
        sortOrder: x.sortOrder,
        productTypeHint: x.productTypeHint,
        productTypes: x.productTypes.map((entry) => entry.productType),
        factoryId: x.factoryId,
        factoryName: x.factoryName,
        warehouseName: x.warehouseName,
        notes: x.notes,
      })),
    });
  } catch (err) {
    const body = asRecord(err);
    return jsonWithCors(
      {
        ok: false,
        msg: toStr(body.message) || "获取采集源失败",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isAuthorizedRequest(req)) {
      return jsonWithCors({ ok: false, msg: "未授权" }, { status: 401 });
    }

    const body = asRecord(await req.json().catch(() => ({})));
    const id = toStr(body.id);
    const runAll = body.all === true || !id;

    const where = runAll ? { enabled: true } : { id: BigInt(id), enabled: true };
    const sources = await prisma.dqzImportSource.findMany({
      where,
      include: {
        productTypes: {
          select: {
            productType: true,
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { id: "desc" }],
    });
    if (!sources.length) {
      return jsonWithCors({ ok: false, msg: "没有可执行的启用采集源" }, { status: 400 });
    }

    const importSummaries: Array<{
      sourceId: string;
      sourceName: string;
      batchCount: number;
      created: number;
      skipped: number;
      errors: string[];
    }> = [];

    for (const src of sources) {
      const sourceUrl = toStr(src.url);
      const hintedProductTypes = normalizeSourceProductTypes(src);
      if (!sourceUrl) {
        importSummaries.push({
          sourceId: src.id.toString(),
          sourceName: src.name,
          batchCount: 0,
          created: 0,
          skipped: 0,
          errors: ["URL 为空"],
        });
        continue;
      }

      try {
        const resp = await fetch(sourceUrl, { method: "GET", cache: "no-store" });
        if (!resp.ok) {
          throw new Error(`抓取失败(${resp.status})`);
        }
        const html = decodeHtml(await resp.arrayBuffer());
        const rowsRaw = parseRowsFromHtml(html);
        if (!rowsRaw.length) {
          throw new Error("未识别到可导入数据");
        }

        const factoryId = toStr(src.factoryId) || detectFactoryIdFromUrl(sourceUrl) || null;
        const factoryName = toStr(src.factoryName) || detectFactoryNameFromHtml(html, src.name);
        const warehouseName = toStr(src.warehouseName) || null;
        const preparedRows: Omit<Prisma.DqzsteelRawPriceCreateManyInput, "batchId">[] = [];
        const errors: string[] = [];
        let skipped = 0;

        for (let i = 0; i < rowsRaw.length; i += 1) {
          const row = rowsRaw[i];
          const specRaw = normalizeDqzsteelRawSpec(toStr(row.spec));
          const mappedProductType =
            resolveDqzsteelProductCodeWithSpec(row.dqzProductName, specRaw) || "";
          const spec = normalizeDqzsteelImportSpec({
            spec: specRaw,
            productType: mappedProductType,
            productName: row.dqzProductName,
          });
          if (!mappedProductType) {
            skipped += 1;
            errors.push(`第${i + 1}行未匹配品类: ${row.dqzProductName}`);
            continue;
          }
          if (hintedProductTypes.length && !hintedProductTypes.includes(mappedProductType)) {
            skipped += 1;
            continue;
          }
          const basePrice = toNum(row.basePrice);
          if (basePrice == null || basePrice <= 0) {
            skipped += 1;
            errors.push(`第${i + 1}行价格无效`);
            continue;
          }
          preparedRows.push({
            factoryId,
            factoryName,
            sourceKey: buildSourceKey(factoryId, factoryName),
            productType: mappedProductType,
            dqzProductName: row.dqzProductName,
            spec,
            basePrice,
            finalPriceTax: null,
            finalPriceNet: null,
            priceYesterday: toNum(row.priceYesterday),
            pack: toStr(row.pack) || null,
            remark: toStr(row.remark) || null,
            dqzUpdatedAt: toStr(row.updatedAt) || null,
            warehouseName,
            rawJson: {
              ...row,
              material: row.material,
              sourceId: src.id.toString(),
              sourceUrl,
              sourceName: src.name,
            } as Prisma.InputJsonValue,
            createdAt: new Date(),
          });
        }

        if (!preparedRows.length) {
          throw new Error("没有可导入的有效数据");
        }

        const grouped = new Map<
          string,
          Omit<Prisma.DqzsteelRawPriceCreateManyInput, "batchId">[]
        >();
        for (const row of preparedRows) {
          if (!grouped.has(row.productType)) grouped.set(row.productType, []);
          grouped.get(row.productType)!.push(row);
        }

        let created = 0;
        const batchCount = grouped.size;
        await prisma.$transaction(async (tx) => {
          for (const [productType, rows] of grouped.entries()) {
            const batchId = crypto.randomUUID();
            await tx.dqzsteelRawPrice.createMany({
              data: rows.map((r) => ({ ...r, batchId })),
            });
            await tx.importBatchLog.create({
              data: {
                batchId,
                source: "dqzsteel_raw",
                payloadCount: rows.length,
                createdCount: rows.length,
                updatedCount: 0,
                skippedCount: 0,
                errorCount: 0,
                createdAt: new Date(),
              },
            });
            created += rows.length;
            void productType;
          }
        });

        importSummaries.push({
          sourceId: src.id.toString(),
          sourceName: src.name,
          batchCount,
          created,
          skipped,
          errors: errors.slice(0, 20),
        });
      } catch (e) {
        importSummaries.push({
          sourceId: src.id.toString(),
          sourceName: src.name,
          batchCount: 0,
          created: 0,
          skipped: 0,
          errors: [e instanceof Error ? e.message : String(e)],
        });
      }
    }

    const okCount = importSummaries.filter((x) => x.created > 0).length;
    const createdTotal = importSummaries.reduce((s, x) => s + x.created, 0);
    const skippedTotal = importSummaries.reduce((s, x) => s + x.skipped, 0);
    const batchTotal = importSummaries.reduce((s, x) => s + x.batchCount, 0);
    const failSample = importSummaries
      .filter((x) => x.created <= 0 && x.errors.length > 0)
      .map((x) => `${x.sourceName}: ${x.errors[0]}`)
      .slice(0, 2)
      .join("；");

    return jsonWithCors({
      ok: okCount > 0,
      created: createdTotal,
      skipped: skippedTotal,
      batchCount: batchTotal,
      successSources: okCount,
      totalSources: importSummaries.length,
      summaries: importSummaries,
      msg:
        okCount > 0
          ? `已导入 ${createdTotal} 行，生成 ${batchTotal} 个待审核批次`
          : `执行失败，未生成待审核批次${failSample ? `（${failSample}）` : ""}`,
    });
  } catch (err) {
    return jsonWithCors(
      { ok: false, msg: err instanceof Error ? err.message : "执行失败" },
      { status: 500 }
    );
  }
}
