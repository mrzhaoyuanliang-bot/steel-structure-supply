// src/app/api/products/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signUrlFromOssUrl } from "@/utils/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SIGN_URL_EXPIRES = 3600 * 2;

function safeIso(d: unknown): string | null {
  try {
    const x = d instanceof Date ? d : new Date(d as string | number | Date);
    if (Number.isNaN(x.getTime())) return null;
    return x.toISOString();
  } catch {
    return null;
  }
}

function isLocalImagePath(u: string) {
  return u.startsWith("/images/") || u.startsWith("/uploads/") || u.startsWith("/");
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || "1"));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || "20")));
    const q = (searchParams.get("q") || "").trim();

    const where = q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { spec: { contains: q, mode: "insensitive" } },
            { category: { contains: q, mode: "insensitive" } },
          ],
        }
      : {};

    const [total, rows] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          productType: true,
          spec: true,
          price: true,
          price_no_tax: true,
          unit: true,
          main_image: true,
          main_image_thumb: true,

          // ✅ 执行标准字段
          standardCode: true,
          standardRef: {
            select: { code: true, slug: true, title: true },
          },

          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    const items = await Promise.all(
      rows.map(async (p) => {
        let main = p.main_image;
        let mainThumb = p.main_image_thumb;

        // 仅对非本地路径、且看起来像 http(s) 的 OSS 链接做签名
        if (main && !isLocalImagePath(main) && /^https?:\/\//i.test(main)) {
          try {
            main = await signUrlFromOssUrl(main, SIGN_URL_EXPIRES);
          } catch (e) {
            console.error(`Failed to sign main_image for product ${p.id}:`, e);
          }
        }

        // 对缩略图也进行签名处理
        if (mainThumb && !isLocalImagePath(mainThumb) && /^https?:\/\//i.test(mainThumb)) {
          try {
            mainThumb = await signUrlFromOssUrl(mainThumb, SIGN_URL_EXPIRES);
          } catch (e) {
            console.error(`Failed to sign main_image_thumb for product ${p.id}:`, e);
          }
        }

        return {
          ...p,
          main_image: main,
          main_image_thumb: mainThumb,
          createdAt: safeIso(p.createdAt),
          updatedAt: safeIso(p.updatedAt),
        };
      })
    );

    return NextResponse.json({ ok: true, items, total, page, pageSize });
  } catch (error: unknown) {
    console.error("❌ /api/products GET error:", error);
    return NextResponse.json(
      { ok: false, error: getErrorMessage(error) || "数据库连接失败", items: [] },
      { status: 500 }
    );
  }
}

function getErrorMessage(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof Error) return error.message || null;
  if (typeof error === "string") return error;
  return null;
}
