// src/app/api/hold-orders/from-contract/[contractId]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { createOrGetHoldOrderFromContract } from "@/lib/hold-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseContractId(value: string) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ contractId: string }> }
) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
    }

    const { contractId: rawId } = await context.params;
    const contractId = parseContractId(rawId);
    if (!contractId) {
      return NextResponse.json({ ok: false, msg: "合同 ID 无效" }, { status: 400 });
    }

    const order = await createOrGetHoldOrderFromContract(user.id, contractId);
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "打开留货单失败";
    console.error("打开留货单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
