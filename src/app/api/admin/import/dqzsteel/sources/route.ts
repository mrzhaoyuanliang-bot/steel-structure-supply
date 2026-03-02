import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LooseRecord = Record<string, unknown>;

const ALLOW_ORIGIN = "*";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOW_ORIGIN,
    "Access-Control-Allow-Methods": "GET,OPTIONS",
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

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

export async function GET(req: NextRequest) {
  try {
    const expectedToken = toStr(process.env.ADMIN_IMPORT_TOKEN);
    if (!expectedToken) {
      return jsonWithCors({ ok: false, msg: "服务端未配置 ADMIN_IMPORT_TOKEN" }, { status: 500 });
    }

    const requestToken = toStr(req.headers.get("x-admin-import-token"));
    if (!requestToken || requestToken !== expectedToken) {
      return jsonWithCors({ ok: false, msg: "导入令牌无效" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const enabledOnly = toStr(searchParams.get("enabledOnly")) !== "0";

    const list = await prisma.dqzImportSource.findMany({
      where: enabledOnly ? { enabled: true } : undefined,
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
