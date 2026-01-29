// src/app/api/favorites/toggle/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { buildFavoriteKey, buildRowKey, splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";
import { getParseStrategy } from "@/lib/productCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 统一：把 × x X → *，去空格 */
function normSpec(spec: string | null): string | null {
  if (!spec) return null;
  const s = String(spec).trim();
  if (!s) return null;
  return s.replace(/[\s]/g, "").replace(/[×xX]/g, "*");
}

/** 抽取字符串中的第一个数字（含小数） */
function pickFirstNumber(s: string): string | null {
  const m = String(s || "").match(/(\d+(?:\.\d+)?)/);
  return m?.[1] ? m[1] : null;
}

/** Base：宽*厚 → 取第二段 */
function parseBaseThicknessFromSpec(spec: string | null): string | null {
  const s = normSpec(spec);
  if (!s) return null;
  const m = s.match(/^(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)$/);
  return m?.[2] || null;
}

/** Pipe：...*厚 → 取最后一段数字 */
function parsePipeThicknessFromSpec(spec: string | null): string | null {
  const s = normSpec(spec);
  if (!s) return null;
  if (!s.includes("*")) return null;
  const last = s.split("*").pop() || "";
  return pickFirstNumber(last);
}

/** 更稳的 kind 识别：优先 productType（来自 splitUnifiedKey），其次 fallback */
function detectKindFromKey(key: string): "base" | "pipe" | "steel" | "unknown" {
  const k = String(key || "").trim();
  if (!k) return "unknown";

  try {
    const meta: any = splitUnifiedKey(k);
    const pt = String((meta as any).productType || "").toLowerCase();

    // pipe
    if (/(pipe|tube)/i.test(pt)) return "pipe";

    // steel profiles
    if (/(angle|channel|u_steel|profile|h_beam|i_beam|beam)/i.test(pt)) return "steel";

    // base coils/strips/plates/sheets
    if (/(strip|coil|plate|sheet|band)/i.test(pt)) return "base";
  } catch {
    // ignore
  }

  // key fallback（尽量宽松）
  if (/(pipe|tube)/i.test(k)) return "pipe";
  if (/(angle|channel|u_steel|profile|h_beam|i_beam|beam)/i.test(k)) return "steel";
  if (/(strip|coil|plate|sheet|band)/i.test(k)) return "base";

  return "unknown";
}

/**
 * 从 key 中兜底解析 productType/spec/material
 * 注意：你现在 key 里 T: 会写反，所以 thickness 不信 key 的 T:
 */
function parseFromKeyFallback(key: string): {
  productType?: string | null;
  spec?: string | null;
  material?: string | null;
} {
  const k = String(key || "").trim();
  if (!k) return {};

  const parts = k
    .split("|")
    .map((x) => x.trim())
    .filter(Boolean);

  const out: any = {};
  if (parts.length >= 2) out.productType = parts[1] || null;
  if (parts.length >= 3) out.spec = parts[2] || null;

  const mPart = parts.find((p) => /^M:/i.test(p));
  if (mPart) out.material = mPart.split(":")[1]?.trim()?.toUpperCase() || null;

  return out;
}

export async function POST(req: Request) {
  try {
    const u = await getUserFromRequest();
    if (!(u as any).id) return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const productId = Number((body as any).productId || 0);
    const rawKey = String((body as any).key || "").trim();
    const on =
      typeof (body as any).on === "boolean"
        ? ((body as any).on as boolean)
        : (body as any).on === "true"
          ? true
          : (body as any).on === "false"
            ? false
            : null;

    // ✅ 允许前端传 specification 用于展示/冗余存档，但 thickness 一律不信
    const specFromBody =
      (body as any).specification == null ? null : String(body.specification).trim() || null;

    if (!rawKey) {
      return NextResponse.json({ ok: false, msg: "key 缺失（收藏必须传 key）" }, { status: 400 });
    }
    if (!Number.isFinite(productId) || productId <= 0) {
      return NextResponse.json({ ok: false, msg: "productId 缺失或非法" }, { status: 400 });
    }

    const rawWarehouse = String(
      (body as any).warehouseName || (body as any).warehouse || (body as any).factory || ""
    ).trim();

    let metaKey: any = null;
    try {
      metaKey = splitUnifiedKey(rawKey);
    } catch {
      metaKey = null;
    }

    const key = (() => {
      const hasWarehouse = !!metaKey?.warehouseName;
      if (hasWarehouse || !rawWarehouse) return rawKey;
      if (!metaKey?.productType || !metaKey?.spec) return rawKey;
      return buildFavoriteKey({
        productType: metaKey.productType,
        spec: metaKey.spec,
        thickness: metaKey.thickness ?? null,
        material: metaKey.material ?? null,
        warehouseName: rawWarehouse,
      });
    })();

    const baseKey =
      metaKey?.productType && metaKey?.spec
        ? buildRowKey({
            productType: metaKey.productType,
            spec: metaKey.spec,
            thickness: metaKey.thickness ?? null,
            material: metaKey.material ?? null,
          })
        : rawKey.replace(/\|W:.*$/i, "");

    const where = { userId: String(u.id), key };

    const existed = await prisma.favorite.findFirst({ where, select: { id: true } });

    if (on === false) {
      if (existed) {
        await prisma.favorite.deleteMany({ where });
      }
      if (baseKey && baseKey !== key) {
        await prisma.favorite.deleteMany({
          where: { userId: String(u.id), key: baseKey },
        });
      }
      return NextResponse.json({ ok: true, favorited: false, productId, key });
    }

    if (on === true && existed) {
      return NextResponse.json({ ok: true, favorited: true, productId, key });
    }

    if (existed) {
      await prisma.favorite.deleteMany({ where });
      if (baseKey && baseKey !== key) {
        await prisma.favorite.deleteMany({
          where: { userId: String(u.id), key: baseKey },
        });
      }
      return NextResponse.json({ ok: true, favorited: false, productId, key });
    }

    if (baseKey && baseKey !== key) {
      await prisma.favorite.deleteMany({
        where: { userId: String(u.id), key: baseKey },
      });
    }

    const meta = (() => {
      try {
        return splitUnifiedKey(key) as unknown;
      } catch {
        return null;
      }
    })();

    const fb = parseFromKeyFallback(key);

    const materialRaw = String((meta as any)?.material || "").trim();
    const thicknessRaw = (meta as any)?.thickness;
    const materialOk = materialRaw && materialRaw.toUpperCase() !== "UNDEFINED";
    const thicknessOk =
      thicknessRaw !== null && thicknessRaw !== undefined && String(thicknessRaw).trim() !== "";

    // ✅ 禁止缺字段收藏（只在创建时校验，不影响取消）
    if (!existed) {
      const kind = detectKindFromKey(key);
      if (kind === "steel") {
        if (!materialOk) {
          return NextResponse.json(
            { ok: false, msg: "收藏失败：材质缺失，暂不可收藏" },
            { status: 400 }
          );
        }
      } else {
        if (!materialOk || !thicknessOk) {
          return NextResponse.json(
            { ok: false, msg: "收藏失败：材质/厚度缺失，暂不可收藏" },
            { status: 400 }
          );
        }
      }
    }

    // ✅ specification：body > meta.spec > fallback.spec
    const specificationRaw = specFromBody || (meta as any)?.spec || (fb as any).spec || null;
    const specification = normSpec(specificationRaw);

    // ✅ thickness：一律后端重新算，不信 body，不信 key 的 T:
    const kind = detectKindFromKey(key);

    let thickness: string | null = null;
    const metaThickness = thicknessOk ? String(thicknessRaw).trim() : null;
    const productType = String((meta as any)?.productType || (fb as any)?.productType || "").trim();
    const strategy = productType ? getParseStrategy(productType) : null;

    if (kind === "steel") {
      thickness = null;
    } else if (strategy === "MODEL_THICKNESS") {
      thickness = metaThickness || parseBaseThicknessFromSpec(specification);
    } else if (kind === "pipe") {
      thickness = parsePipeThicknessFromSpec(specification) || metaThickness;
    } else if (kind === "base") {
      thickness = parseBaseThicknessFromSpec(specification) || metaThickness;
    } else {
      // unknown：先按 base 规则试，再按 pipe 规则试
      thickness =
        parseBaseThicknessFromSpec(specification) ||
        parsePipeThicknessFromSpec(specification) ||
        metaThickness;
    }

    await prisma.favorite.create({
      data: {
        userId: String(u.id),
        productId,
        key,
        specification,
        thickness,
      },
    });

    return NextResponse.json({ ok: true, favorited: true, productId, key });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, msg: (e as Error)?.message || "favorites toggle error" },
      { status: 500 }
    );
  }
}
