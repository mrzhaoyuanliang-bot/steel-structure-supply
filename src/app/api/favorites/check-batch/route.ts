// src/app/api/favorites/check-batch/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { buildRowKey, splitUnifiedKey } from "@/lib/pricing/unifiedSnapshot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function uniqKeys(keys: unknown, limit = 300) {
  const arr = Array.isArray(keys) ? keys : [];
  const out: string[] = [];
  const set = new Set<string>();

  for (const k of arr) {
    const s = String(k || "").trim();
    if (!s) continue;
    if (set.has(s)) continue;
    set.add(s);
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

export async function POST(req: Request) {
  try {
    const u = await getUserFromRequest();
    if (!u?.id) return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const keys = uniqKeys((body as { keys?: unknown }).keys, 300);
    if (!keys.length) {
      return NextResponse.json({ ok: true, favoritedKeys: [], set: {} });
    }

    const baseKeys: string[] = [];
    const baseSet = new Set<string>();
    for (const k of keys) {
      try {
        const meta = splitUnifiedKey(k);
        const baseKey = buildRowKey({
          productType: meta.productType,
          spec: meta.spec,
          thickness: meta.thickness ?? null,
          material: meta.material ?? null,
        });
        if (baseKey && baseKey !== k && !baseSet.has(baseKey)) {
          baseSet.add(baseKey);
          baseKeys.push(baseKey);
        }
      } catch {
        // ignore
      }
    }

    const rows = await prisma.favorite.findMany({
      where: { userId: String(u.id), key: { in: [...keys, ...baseKeys] } },
      select: { key: true },
    });

    const favoritedKeys = rows.map((r) => String(r.key || "").trim()).filter(Boolean);
    const favSet = new Set(favoritedKeys);
    const set: Record<string, true> = {};
    for (const k of keys) {
      if (favSet.has(k)) {
        set[k] = true;
        continue;
      }
      try {
        const meta = splitUnifiedKey(k);
        const baseKey = buildRowKey({
          productType: meta.productType,
          spec: meta.spec,
          thickness: meta.thickness ?? null,
          material: meta.material ?? null,
        });
        if (baseKey && favSet.has(baseKey)) set[k] = true;
      } catch {
        // ignore
      }
    }

    return NextResponse.json({ ok: true, favoritedKeys, set });
  } catch (e: unknown) {
    return NextResponse.json(
      { ok: false, msg: e instanceof Error ? e.message : "favorites check-batch error" },
      { status: 500 }
    );
  }
}
