import { NextResponse } from "next/server";
// 建议从 lib 导入全局 prisma 实例
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import * as XLSX from "xlsx";

export const runtime = "nodejs";

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord | null =>
  value && typeof value === "object" ? (value as LooseRecord) : null;

const toNumber = (value: unknown, fallback = 0) => {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const toStringSafe = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : value == null ? fallback : String(value);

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
    else if (category === "pipe") {
      let supplier = await prisma.supplier.findFirst({ where: { name: factory } });
      if (!supplier) {
        supplier = await prisma.supplier.create({
          data: { name: factory, shortName: factory, isActive: true },
        });
      }

      // 清洗数据
      const validRows = jsonData
        .map((row) => {
          const rowTyped = asRecord(row);
          const spec = toStringSafe(
            rowTyped?.["规格"] ?? rowTyped?.["Spec"] ?? rowTyped?.["spec"] ?? ""
          );
          const thickness = toNumber(
            rowTyped?.["厚度"] ?? rowTyped?.["Thickness"] ?? rowTyped?.["thickness"] ?? 0
          );
          const priceTax = toNumber(
            rowTyped?.["含税价"] ?? rowTyped?.["Price"] ?? rowTyped?.["price"] ?? 0
          );
          const priceNet = toNumber(rowTyped?.["不含税价"] ?? 0);

          // 读取库存
          const inventory = toStringSafe(
            rowTyped?.["库存"] ?? rowTyped?.["Stock"] ?? rowTyped?.["数量"] ?? "有货"
          );

          if (!spec || !thickness || !priceTax) return null;

          return {
            productType,
            factory,
            spec,
            specRaw: spec,
            side: parseSideFromStr(spec),
            thickness,
            priceTax,
            priceNet: priceNet || null,
            inventory,
            supplierId: supplier!.id,
            warehouseName: supplier!.warehouseName,
          };
        })
        .filter(Boolean) as Array<{
        productType: string;
        factory: string;
        spec: string;
        specRaw: string;
        side: number;
        thickness: number;
        priceTax: number;
        priceNet: number | null;
        inventory: string;
        supplierId: number;
        warehouseName: string | null;
      }>;

      // 事务写入
      await prisma.$transaction(async (tx) => {
        await tx.pipeMatrix.deleteMany({ where: { productType, factory } });

        if (validRows.length > 0) {
          await tx.pipeMatrix.createMany({ data: validRows });
        }

        // 写入快照
        await tx.pipeSnapshot.create({
          data: {
            productType,
            factory,
            warehouseName: supplier!.warehouseName,
            snapshotJson: {
              rows: validRows.map((r) => ({
                spec: r.spec,
                thickness: r.thickness,
                priceTax: r.priceTax,
                inventory: r.inventory,
              })),
              source: "excel_upload",
              uploadTime: new Date(),
            },
          },
        });
      });
      count = validRows.length;
    }

    // =========================================================
    // 分发逻辑 C: 型钢类 (Profile) -> SteelProfilePrice + SteelSnapshot
    // =========================================================
    else if (category === "profile") {
      let supplier = await prisma.supplier.findFirst({ where: { name: factory } });
      if (!supplier) {
        supplier = await prisma.supplier.create({
          data: { name: factory, shortName: factory, isActive: true },
        });
      }

      const validRows = jsonData
        .map((row) => {
          const rowTyped = asRecord(row);
          const spec = toStringSafe(
            rowTyped?.["规格"] ?? rowTyped?.["Spec"] ?? rowTyped?.["型号"] ?? ""
          );
          const weight = toNumber(rowTyped?.["支重"] ?? rowTyped?.["Weight"] ?? rowTyped?.["米重"] ?? 0);
          const priceTax = toNumber(rowTyped?.["含税价"] ?? rowTyped?.["Price"] ?? 0);

          // 读取库存
          const inventory = toStringSafe(
            rowTyped?.["库存"] ?? rowTyped?.["Stock"] ?? rowTyped?.["数量"] ?? "有货"
          );

          if (!spec || !priceTax) return null;

          return {
            profileType: productType,
            factory,
            spec,
            weightPerMeter: weight,
            priceTax,
            inventory,
            warehouseName: supplier!.warehouseName,
          };
        })
        .filter(Boolean) as Array<{
        profileType: string;
        factory: string;
        spec: string;
        weightPerMeter: number;
        priceTax: number;
        inventory: string;
        warehouseName: string | null;
      }>;

      await prisma.$transaction(async (tx) => {
        await tx.steelProfilePrice.deleteMany({ where: { profileType: productType, factory } });

        if (validRows.length > 0) {
          await tx.steelProfilePrice.createMany({ data: validRows });
        }

        await tx.steelSnapshot.create({
          data: {
            profileType: productType,
            factory,
            warehouseName: supplier!.warehouseName,
            snapshotJson: {
              rows: validRows.map((r) => ({
                spec: r.spec,
                weightPerMeter: r.weightPerMeter,
                priceTax: r.priceTax,
                inventory: r.inventory,
              })),
              source: "excel_upload",
              uploadTime: new Date(),
            },
          },
        });
      });
      count = validRows.length;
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
