// src/app/api/hold-orders/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { createHoldOrder, listHoldOrdersByUser } from "@/lib/hold-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { HoldOrderCreatePayload } from "@/types/hold-order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseListId(value: string | null) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function parseContractId(value: string | null) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function assertHoldOrderPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "favorites.hold_order");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const listId = parseListId(req.nextUrl.searchParams.get("listId"));
    const contractId = parseContractId(req.nextUrl.searchParams.get("contractId"));
    const rows = await listHoldOrdersByUser(user.id, listId, contractId);
    return NextResponse.json({ ok: true, rows });
  } catch (error) {
    console.error("获取留货单列表失败:", error);
    return NextResponse.json({ ok: false, msg: "获取留货单列表失败" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const body = (await req.json().catch(() => null)) as HoldOrderCreatePayload | null;
    if (!body || !Array.isArray(body.items)) {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const order = await createHoldOrder(user.id, body);
    return NextResponse.json({ ok: true, msg: "留货单创建成功", order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "创建留货单失败";
    console.error("创建留货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
