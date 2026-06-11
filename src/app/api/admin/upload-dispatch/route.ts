import { NextResponse } from "next/server";
// 建议从 lib 导入全局 prisma 实例
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import * as XLSX from "xlsx";
import { PRODUCT_CATALOG_MAP, isBasePriceProduct } from "@/lib/productCatalog";
import { resolveDqzsteelProductCodeWithSpec } from "@/lib/importers/dqzsteelProductMap";
import {
  normalizeDqzsteelImportSpec,
  normalizeDqzsteelRawSpec,
} from "@/lib/importers/dqzsteelSpec";

export const runtime = "nodejs";

const PIPE_PRODUCT_TYPES = new Set([
  "galvanized_square_rect_pipe",
  "strip_galvanized_square_rect_pipe",
  "square_rect_pipe",
  "zam_square_rect_pipe",
  "pipe_black",
  "pipe_gi",
  "strip_galvanized_round_pipe",
  "zam_round_pipe",
  "spiral_weld_pipe",
]);

const STEEL_PROFILE_TYPES = new Set([
  "angle_steel",
  "angle_steel_gi",
  "u_steel",
  "u_steel_gi",
  "h_steel",
  "i_beam",
  "i_beam_gi",
  "flat_bar",
  "flat_hot_steel",
  "flat_gi_steel",
  "round_steel",
  "round_gi_steel",
]);

const DRAFT_SUPPORTED_TYPES = new Set([...PIPE_PRODUCT_TYPES, ...STEEL_PROFILE_TYPES]);

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const toStringSafe = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : value == null ? fallback : String(value);

const toNullableNumber = (value: unknown): number | null => {
  const n =
    typeof value === "number"
      ? value
      : Number(
          String(value ?? "")
            .replace(/[,\s]/g, "")
            .trim()
        );
  return Number.isFinite(n) ? n : null;
};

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

function buildExcelDetailSourceKey(factory: string) {
  return `EXCEL_DETAIL:${toStringSafe(factory).trim()}`.slice(0, 120);
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    const productType = formData.get("productType") as string;
    const factory = formData.get("factory") as string;
    const category = formData.get("category") as string; // 'base' | 'pipe' | 'profile'
    const batchWarehouseName = toStringSafe(formData.get("warehouseName")).trim();
    const batchLatitude = toNullableNumber(formData.get("latitude"));
    const batchLongitude = toNullableNumber(formData.get("longitude"));
    const batchIncludeTax = toStringSafe(formData.get("includeTax")) !== "0";
    const batchDiscountRate = toNullableNumber(formData.get("discountRate"));
    const batchProfitWithTax = toNullableNumber(formData.get("profitWithTax"));
    const batchProfitWithoutTax = toNullableNumber(formData.get("profitWithoutTax"));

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
      if (!isBasePriceProduct(productType)) {
        return NextResponse.json(
          { ok: false, error: `当前品类不支持明细价目表导入: ${productType}` },
          { status: 400 }
        );
      }

      type DetailRow = Omit<Prisma.DqzsteelRawPriceCreateManyInput, "batchId">;
      const preparedRows: DetailRow[] = [];
      const errors: Array<{ index: number; reason: string; spec?: string }> = [];
      let skipped = 0;

      for (let i = 0; i < jsonData.length; i += 1) {
        const rowTyped = asRecord(jsonData[i]);
        const specRaw =
          readCell(rowTyped, ["规格", "Spec", "spec", "型号", "model"]) ||
          readCell(rowTyped, ["宽度", "Width", "width"]);
        const thicknessRaw = readCell(rowTyped, ["厚度", "Thickness", "thickness"]);
        const widthRaw = readCell(rowTyped, ["宽度", "Width", "width"]);
        const material =
          toStringSafe(readCell(rowTyped, ["材质", "Material", "material", "牌号", "钢种"]))
            .trim()
            .toUpperCase() || null;
        const rawPrice =
          toNullableNumber(readCell(rowTyped, ["原始价", "进价", "basePrice", "BasePrice"])) ??
          toNullableNumber(readCell(rowTyped, ["含税价", "含税", "taxPrice"])) ??
          toNullableNumber(readCell(rowTyped, ["不含税价", "净价", "netPrice"])) ??
          toNullableNumber(readCell(rowTyped, ["Price", "price", "单价", "价格"]));
        const warehouseName =
          readCell(rowTyped, ["仓库", "仓库名", "库房"]) || batchWarehouseName || null;
        const pack = readCell(rowTyped, ["包装形式", "包装", "包"]) || null;
        const remark = readCell(rowTyped, ["备注", "remark", "Remark"]) || null;
        const updatedAt = readCell(rowTyped, ["更新时间", "更新", "time", "update_time"]) || null;

        if (!specRaw) {
          skipped += 1;
          errors.push({ index: i, reason: "规格/宽度为空" });
          continue;
        }

        if (rawPrice == null || rawPrice <= 0) {
          skipped += 1;
          errors.push({ index: i, reason: "原始价格无效", spec: specRaw });
          continue;
        }

        preparedRows.push({
          factoryId: null,
          factoryName: factory,
          sourceKey: buildExcelDetailSourceKey(factory),
          productType,
          dqzProductName: PRODUCT_CATALOG_MAP[productType]?.label || "厂家明细价目",
          spec: toStringSafe(specRaw).trim(),
          basePrice: rawPrice,
          finalPriceTax: null,
          finalPriceNet: null,
          priceYesterday: null,
          pack,
          remark,
          dqzUpdatedAt: updatedAt,
          warehouseName,
          rawJson: {
            ...(rowTyped || {}),
            rowIndex: i + 1,
            thickness: thicknessRaw || null,
            width: widthRaw || null,
            material,
            sourceName: factory,
            sourceMode: "detail_import",
            auditStatus: "active",
            includeTax: batchIncludeTax,
            discountRate: batchDiscountRate,
            profitWithTax: batchProfitWithTax,
            profitWithoutTax: batchProfitWithoutTax,
            latitude: batchLatitude,
            longitude: batchLongitude,
            batchWarehouseName: batchWarehouseName || null,
          } as Prisma.InputJsonValue,
          createdAt: new Date(),
        });
      }

      if (preparedRows.length === 0) {
        return NextResponse.json(
          { ok: false, error: "没有可导入的有效明细", skipped, errors },
          { status: 400 }
        );
      }

      const batchId = crypto.randomUUID();
      await prisma.$transaction(async (tx) => {
        await tx.dqzsteelRawPrice.createMany({
          data: preparedRows.map((r) => ({ ...r, batchId })),
        });
        await tx.importBatchLog.create({
          data: {
            batchId,
            source: "excel_detail_raw",
            payloadCount: jsonData.length,
            createdCount: preparedRows.length,
            updatedCount: 0,
            skippedCount: skipped,
            errorCount: errors.length,
            createdAt: new Date(),
          },
        });
      });

      count = preparedRows.length;
      return NextResponse.json({
        ok: true,
        mode: "detail-draft",
        count,
        skipped,
        errors,
        batchId,
        msg: "已生成厂家明细价目待审核批次",
      });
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
        const inputPriceNum =
          toNullableNumber(readCell(rowTyped, ["原始价", "进价", "basePrice", "BasePrice"])) ??
          toNullableNumber(readCell(rowTyped, ["含税价", "含税", "taxPrice"])) ??
          toNullableNumber(readCell(rowTyped, ["不含税价", "净价", "netPrice"])) ??
          toNullableNumber(readCell(rowTyped, ["Price", "price", "单价", "价格"]));
        const priceYesterdayNum = toNullableNumber(readCell(rowTyped, ["昨日", "昨日价"]));
        const pack = readCell(rowTyped, ["包装形式", "包装", "包"]);
        const remarkBase = readCell(rowTyped, ["备注", "remark", "Remark"]);
        const warehouseName =
          readCell(rowTyped, ["仓库", "仓库名", "库房"]) || batchWarehouseName || null;
        const updatedAt = readCell(rowTyped, ["更新时间", "更新", "time", "update_time"]) || null;
        const productNameFromRow = readCell(rowTyped, ["产品类型", "品类", "product", "产品"]);
        const material =
          toStringSafe(readCell(rowTyped, ["材质", "Material", "material", "牌号", "钢种"]))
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
        if (inputPriceNum == null || inputPriceNum <= 0) {
          skipped += 1;
          errors.push({ index: i, reason: "原始价格无效", spec: specRaw });
          continue;
        }

        let specNormalized = normalizeDqzsteelRawSpec(specRaw);
        const thkNum = toNullableNumber(thkRaw);
        if (thkNum != null && thkNum > 0 && !specNormalized.includes("*")) {
          specNormalized = `${specNormalized}*${thkNum}`;
        }

        const resolvedType =
          resolveDqzsteelProductCodeWithSpec(
            productNameFromRow || PRODUCT_CATALOG_MAP[selectedProductType]?.label || "",
            specNormalized
          ) || selectedProductType;
        specNormalized = normalizeDqzsteelImportSpec({
          spec: specNormalized,
          productType: resolvedType,
          productName: productNameFromRow || PRODUCT_CATALOG_MAP[resolvedType]?.label || "",
        });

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
          dqzProductName:
            productNameFromRow || PRODUCT_CATALOG_MAP[resolvedType]?.label || "Excel导入",
          spec: specNormalized,
          basePrice: inputPriceNum,
          finalPriceTax: null,
          finalPriceNet: null,
          priceYesterday: priceYesterdayNum,
          pack: pack || null,
          remark,
          dqzUpdatedAt: updatedAt,
          warehouseName,
          rawJson: {
            ...(rowTyped || {}),
            material,
            sourceName: factory,
            factoryName: factory,
            productType: resolvedType,
            includeTax: batchIncludeTax,
            discountRate: batchDiscountRate,
            profitWithTax: batchProfitWithTax,
            profitWithoutTax: batchProfitWithoutTax,
            latitude: batchLatitude,
            longitude: batchLongitude,
            batchWarehouseName: batchWarehouseName || null,
          } as Prisma.InputJsonValue,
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
