import { NextResponse } from "next/server";
// 建议从 lib 导入全局 prisma 实例
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import * as XLSX from "xlsx";
import { PRODUCT_CATALOG_MAP } from "@/lib/productCatalog";
import { resolveDqzsteelProductCodeWithSpec } from "@/lib/importers/dqzsteelProductMap";

export const runtime = "nodejs";

const PIPE_PRODUCT_TYPES = new Set([
  "galvanized_square_pipe",
  "square_pipe",
  "rect_pipe",
  "galvanized_rect_pipe",
  "pipe_black",
  "pipe_gi",
  "spiral_weld_pipe",
]);

const STEEL_PROFILE_TYPES = new Set([
  "angle_steel",
  "angle_steel_gi",
  "u_steel",
  "u_steel_gi",
  "h_steel",
  "i_beam",
  "flat_bar",
]);

const DRAFT_SUPPORTED_TYPES = new Set([...PIPE_PRODUCT_TYPES, ...STEEL_PROFILE_TYPES]);

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const toNumber = (value: unknown, fallback = 0) => {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const toStringSafe = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : value == null ? fallback : String(value);

const toNullableNumber = (value: unknown): number | null => {
  const n =
    typeof value === "number" ? value : Number(String(value ?? "").replace(/[,\s]/g, "").trim());
  return Number.isFinite(n) ? n : null;
};

const normalizeSpec = (value: string) =>
  String(value || "")
    .replace(/[×xX]/g, "*")
    .replace(/\s+/g, "")
    .trim();

const extractMaterial = (value: unknown): string | null => {
  const text = toStringSafe(value).trim();
  if (!text) return null;
  if (/^[A-Za-z][A-Za-z0-9/.-]{1,31}$/.test(text)) {
    return text.toUpperCase();
  }
  const match = text.match(/材质[:：]?\s*([A-Za-z0-9]+(?:\/[A-Za-z0-9]+)?)/i);
  if (!match) return null;
  const material = toStringSafe(match[1]).toUpperCase();
  return material || null;
};

const readCell = (row: LooseRecord | null, names: string[], fallback = "") => {
  if (!row) return fallback;
  for (const name of names) {
    const v = row[name];
    const s = toStringSafe(v).trim();
    if (s) return s;
  }
  return fallback;
};

/**
 * 辅助：解析管类规格获取边长 (用于 PipeMatrix 的 side 字段排序)
 * 例如: "50*50" -> 50, "4分" -> 21.3
 */
function parseSideFromStr(spec: string): number {
  if (!spec) return 0;
  const s = String(spec).trim();

  // 处理圆管寸/分
  const roundMap: Record<string, number> = {
    "4分": 21.3,
    "6分": 26.9,
    "1寸": 33.7,
    "1.2寸": 42.4,
    "1寸2": 42.4,
    "1.5寸": 48.3,
    "1寸半": 48.3,
    "2寸": 60.3,
    "2.5寸": 76.1,
    "3寸": 88.9,
    "4寸": 114.3,
    "5寸": 140,
    "6寸": 165,
    "8寸": 219,
  };
  if (roundMap[s]) return roundMap[s];

  // 处理方管 50*50 或 50x50
  const num = parseFloat(s.split(/[*x×]/i)[0]);
  return isNaN(num) ? 0 : num;
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const productType = formData.get("productType") as string;
    const factory = formData.get("factory") as string;
    const category = formData.get("category") as string; // 'base' | 'pipe' | 'profile'

    // 1. 校验参数
    if (!file || !productType || !factory || !category) {
      return NextResponse.json({ ok: false, error: "缺少必要参数" }, { status: 400 });
    }

    // 2. 读取 Excel
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    // ⭐ 修复点：这里显式泛型 unknown，告诉 TS 返回的是 unknown[]，从而兼容 Prisma 的 Json 类型
    const jsonData = XLSX.utils.sheet_to_json<unknown>(sheet);

    if (!jsonData || jsonData.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Excel 文件内容为空或格式不正确" },
        { status: 400 }
      );
    }

    let count = 0;

    // =========================================================
    // 分发逻辑 A: 基础价格类 (Base) -> productbaseprice
    // =========================================================
    if (category === "base") {
      const existRecord = await prisma.productbaseprice.findFirst({
        where: { productType, factory },
      });

      if (existRecord) {
        // 更新 specJson
        await prisma.productbaseprice.update({
          where: { id: existRecord.id },
          data: {
            specJson: jsonData as unknown as Prisma.InputJsonValue,
            specGeneratedAt: new Date(),
          },
        });
      } else {
        // 创建新记录
        await prisma.productbaseprice.create({
          data: {
            productType,
            factory,
            basePrice: 0,
            specJson: jsonData as unknown as Prisma.InputJsonValue,
            specGeneratedAt: new Date(),
          },
        });
      }
      count = jsonData.length;
    }

    // =========================================================
    // 分发逻辑 B: 管类 (Pipe) -> PipeMatrix + PipeSnapshot
    // =========================================================
    else if (category === "pipe" || category === "profile") {
      const selectedProductType = toStringSafe(productType).trim();
      if (!DRAFT_SUPPORTED_TYPES.has(selectedProductType)) {
        return NextResponse.json(
          { ok: false, error: `当前品类不支持待审核草稿导入: ${selectedProductType}` },
          { status: 400 }
        );
      }

      type DraftRow = Omit<Prisma.DqzsteelRawPriceCreateManyInput, "batchId">;
      const preparedRows: DraftRow[] = [];
      const errors: Array<{ index: number; reason: string; spec?: string }> = [];
      let skipped = 0;

      for (let i = 0; i < jsonData.length; i += 1) {
        const rowTyped = asRecord(jsonData[i]);
        const specRaw = readCell(rowTyped, ["规格", "Spec", "spec", "型号", "model"]);
        const thkRaw = readCell(rowTyped, ["厚度", "Thickness", "thickness", "壁厚"]);
        const priceTaxNum = toNullableNumber(
          readCell(rowTyped, ["含税价", "Price", "price", "单价", "价格"])
        );
        const priceYesterdayNum = toNullableNumber(readCell(rowTyped, ["昨日", "昨日价"]));
        const pack = readCell(rowTyped, ["包装形式", "包装", "包"]);
        const remarkBase = readCell(rowTyped, ["备注", "remark", "Remark"]);
        const warehouseName = readCell(rowTyped, ["仓库", "仓库名", "库房"]) || null;
        const updatedAt = readCell(rowTyped, ["更新时间", "更新", "time", "update_time"]) || null;
        const productNameFromRow = readCell(rowTyped, ["产品类型", "品类", "product", "产品"]);
        const material =
          toStringSafe(
            readCell(rowTyped, ["材质", "Material", "material", "牌号", "钢种"])
          )
            .trim()
            .toUpperCase() ||
          extractMaterial(remarkBase) ||
          null;
        const weightPerMeter = readCell(rowTyped, ["支重", "米重", "Weight", "weight"]);

        if (!specRaw) {
          skipped += 1;
          errors.push({ index: i, reason: "规格为空" });
          continue;
        }
        if (priceTaxNum == null || priceTaxNum <= 0) {
          skipped += 1;
          errors.push({ index: i, reason: "含税价无效", spec: specRaw });
          continue;
        }

        let specNormalized = normalizeSpec(specRaw);
        const thkNum = toNullableNumber(thkRaw);
        if (thkNum != null && thkNum > 0 && !specNormalized.includes("*")) {
          specNormalized = `${specNormalized}*${thkNum}`;
        }

        const resolvedType =
          resolveDqzsteelProductCodeWithSpec(
            productNameFromRow || PRODUCT_CATALOG_MAP[selectedProductType]?.label || "",
            specNormalized
          ) || selectedProductType;

        if (!DRAFT_SUPPORTED_TYPES.has(resolvedType)) {
          skipped += 1;
          errors.push({ index: i, reason: `品类不支持待审核导入: ${resolvedType}`, spec: specRaw });
          continue;
        }

        const sourceKey = `EXCEL:manual:${factory}`.slice(0, 120);
        const remark =
          category === "profile" && weightPerMeter
            ? `${remarkBase ? `${remarkBase} ` : ""}支重:${weightPerMeter}`.trim()
            : remarkBase || null;

        preparedRows.push({
          factoryId: null,
          factoryName: factory,
          sourceKey,
          productType: resolvedType,
          dqzProductName: productNameFromRow || PRODUCT_CATALOG_MAP[resolvedType]?.label || "Excel导入",
          spec: specNormalized,
          basePrice: priceTaxNum,
          finalPriceTax: null,
          finalPriceNet: null,
          priceYesterday: priceYesterdayNum,
          pack: pack || null,
          remark,
          dqzUpdatedAt: updatedAt,
          warehouseName,
          rawJson: { ...(rowTyped || {}), material } as Prisma.InputJsonValue,
          createdAt: new Date(),
        });
      }

      if (preparedRows.length === 0) {
        return NextResponse.json(
          { ok: false, error: "没有可导入的有效数据", skipped, errors },
          { status: 400 }
        );
      }

      const grouped = new Map<string, DraftRow[]>();
      for (const row of preparedRows) {
        if (!grouped.has(row.productType)) grouped.set(row.productType, []);
        grouped.get(row.productType)!.push(row);
      }

      const batchResults: Array<{
        batchId: string;
        productType: string;
        created: number;
        skipped: number;
      }> = [];

      await prisma.$transaction(async (tx) => {
        for (const [pt, rows] of grouped.entries()) {
          const batchId = crypto.randomUUID();
          await tx.dqzsteelRawPrice.createMany({
            data: rows.map((r) => ({ ...r, batchId })),
          });
          await tx.importBatchLog.create({
            data: {
              batchId,
              source: "excel_raw",
              payloadCount: rows.length,
              createdCount: rows.length,
              updatedCount: 0,
              skippedCount: 0,
              errorCount: 0,
              createdAt: new Date(),
            },
          });
          batchResults.push({
            batchId,
            productType: pt,
            created: rows.length,
            skipped: 0,
          });
        }
      });

      count = preparedRows.length;
      return NextResponse.json({
        ok: true,
        mode: "draft",
        count,
        skipped,
        errors,
        batches: batchResults,
        msg:
          batchResults.length > 1
            ? `已按品类拆分为 ${batchResults.length} 个待审核草稿，请到对应矩阵页面审核并入库`
            : "已保存为待审核草稿，请到对应矩阵页面审核并入库",
      });
    }

    return NextResponse.json({ ok: true, count });
  } catch (err) {
    console.error("Upload Dispatch Error:", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "服务器内部错误",
      },
      { status: 500 }
    );
  }
}
