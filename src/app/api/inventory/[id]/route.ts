// src/app/api/inventory/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  deleteInventory,
  getInventoryById,
  revertInventoryConversion,
  updateInventory,
} from "@/lib/inventory";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { InventoryUpdatePayload } from "@/types/inventory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通库存链路" }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const inventoryId = parseId(rawId);
    if (!inventoryId) {
      return NextResponse.json({ ok: false, msg: "库存 ID 无效" }, { status: 400 });
    }

    const inventory = await getInventoryById(user.id, inventoryId);
    if (!inventory) {
      return NextResponse.json({ ok: false, msg: "库存不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, inventory });
  } catch (error) {
    console.error("获取库存详情失败:", error);
    return NextResponse.json({ ok: false, msg: "获取库存详情失败" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通库存链路" }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const inventoryId = parseId(rawId);
    if (!inventoryId) {
      return NextResponse.json({ ok: false, msg: "库存 ID 无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as InventoryUpdatePayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const inventory = await updateInventory(user.id, inventoryId, body);
    return NextResponse.json({ ok: true, inventory });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新库存失败";
    console.error("更新库存失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通库存链路" }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const inventoryId = parseId(rawId);
    if (!inventoryId) {
      return NextResponse.json({ ok: false, msg: "库存 ID 无效" }, { status: 400 });
    }

    const result = await deleteInventory(user.id, inventoryId);
    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除库存失败";
    console.error("删除库存失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通库存链路" }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const inventoryId = parseId(rawId);
    if (!inventoryId) {
      return NextResponse.json({ ok: false, msg: "库存 ID 无效" }, { status: 400 });
    }

    const action = req.nextUrl.searchParams.get("action");
    if (action !== "revert-conversion") {
      return NextResponse.json({ ok: false, msg: "不支持的操作" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as { conversionId?: number } | null;
    const conversionId = Number(body?.conversionId || 0);
    if (!Number.isInteger(conversionId) || conversionId <= 0) {
      return NextResponse.json({ ok: false, msg: "转换记录 ID 无效" }, { status: 400 });
    }

    const inventory = await revertInventoryConversion(user.id, inventoryId, conversionId);
    return NextResponse.json({ ok: true, msg: "规格转换已撤销", inventory });
  } catch (error) {
    const message = error instanceof Error ? error.message : "撤销规格转换失败";
    console.error("撤销规格转换失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
