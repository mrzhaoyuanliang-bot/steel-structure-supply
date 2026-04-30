import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  deletePurchasePaymentRecord,
  getPurchasePaymentRecordDetailById,
  updatePurchasePaymentRecord,
} from "@/lib/purchase-payment-records";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { UpdatePurchasePaymentRecordPayload } from "@/types/purchase-payment-record";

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
    const paymentRecordId = parseId(rawId);
    if (!paymentRecordId) {
      return NextResponse.json({ ok: false, msg: "付款单 ID 无效" }, { status: 400 });
    }

    const record = await getPurchasePaymentRecordDetailById(user.id, paymentRecordId);
    if (!record) {
      return NextResponse.json({ ok: false, msg: "付款单不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, record });
  } catch (error) {
    console.error("获取付款单详情失败:", error);
    return NextResponse.json({ ok: false, msg: "获取付款单详情失败" }, { status: 500 });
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
    const paymentRecordId = parseId(rawId);
    if (!paymentRecordId) {
      return NextResponse.json({ ok: false, msg: "付款单 ID 无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as UpdatePurchasePaymentRecordPayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const record = await updatePurchasePaymentRecord(user.id, paymentRecordId, body);
    return NextResponse.json({ ok: true, msg: "付款单更新成功", record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "付款单更新失败";
    console.error("付款单更新失败:", error);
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
    const paymentRecordId = parseId(rawId);
    if (!paymentRecordId) {
      return NextResponse.json({ ok: false, msg: "付款单 ID 无效" }, { status: 400 });
    }

    const result = await deletePurchasePaymentRecord(user.id, paymentRecordId);
    return NextResponse.json({ ok: true, msg: "付款单已删除", data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除付款单失败";
    console.error("删除付款单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
