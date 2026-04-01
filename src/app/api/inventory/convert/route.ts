// src/app/api/inventory/convert/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { convertInventory } from "@/lib/inventory";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { InventoryConvertPayload } from "@/types/inventory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通库存链路" }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as InventoryConvertPayload | null;
    if (!body) {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const inventory = await convertInventory(user.id, body);
    return NextResponse.json({ ok: true, inventory });
  } catch (error) {
    const message = error instanceof Error ? error.message : "型号转换失败";
    console.error("型号转换失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

