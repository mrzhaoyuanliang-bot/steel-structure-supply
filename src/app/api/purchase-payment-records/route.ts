import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  createPurchasePaymentRecord,
  listPurchasePaymentRecordsByUser,
} from "@/lib/purchase-payment-records";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { CreatePurchasePaymentRecordPayload } from "@/types/purchase-payment-record";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parsePositiveInt(value: string | null) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : 0;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }
    const allowed = await userHasFeaturePermission(user.id, "favorites.hold_order");
    if (!allowed) {
      return NextResponse.json({ ok: false, msg: "当前账号未开通库存链路" }, { status: 403 });
    }

    const items = await listPurchasePaymentRecordsByUser(user.id, {
      purchaseOrderId: parsePositiveInt(req.nextUrl.searchParams.get("purchaseOrderId")) || null,
      contractId: parsePositiveInt(req.nextUrl.searchParams.get("contractId")) || null,
    });

    return NextResponse.json({ ok: true, items });
  } catch (error) {
    console.error("获取付款单列表失败:", error);
    return NextResponse.json({ ok: false, msg: "获取付款单列表失败" }, { status: 500 });
  }
}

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

    const body = (await req.json().catch(() => null)) as CreatePurchasePaymentRecordPayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const record = await createPurchasePaymentRecord(user.id, body);
    return NextResponse.json({ ok: true, msg: "付款单创建成功", record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "付款单创建失败";
    console.error("付款单创建失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
