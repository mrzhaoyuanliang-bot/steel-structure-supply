import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import {
  deletePaymentRecord,
  getPaymentRecordDetailById,
  reversePaymentRecord,
  updatePaymentRecord,
} from "@/lib/payment-records";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { UpdatePaymentRecordPayload } from "@/types/payment-record";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function assertHoldOrderPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "favorites.hold_order");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
  }
  return null;
}

function parsePaymentRecordId(value: string) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const paymentRecordId = parsePaymentRecordId(params.id);
    if (!paymentRecordId) {
      return NextResponse.json({ ok: false, msg: "回款单ID无效" }, { status: 400 });
    }

    const record = await getPaymentRecordDetailById(user.id, paymentRecordId);
    if (!record) {
      return NextResponse.json({ ok: false, msg: "回款单不存在" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, record });
  } catch (error) {
    console.error("获取回款单详情失败:", error);
    return NextResponse.json({ ok: false, msg: "获取回款单详情失败" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const paymentRecordId = parsePaymentRecordId(params.id);
    if (!paymentRecordId) {
      return NextResponse.json({ ok: false, msg: "回款单ID无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as UpdatePaymentRecordPayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const record = await updatePaymentRecord(user.id, paymentRecordId, body);
    return NextResponse.json({ ok: true, msg: "回款单更新成功", record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "回款单更新失败";
    console.error("回款单更新失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const paymentRecordId = parsePaymentRecordId(params.id);
    if (!paymentRecordId) {
      return NextResponse.json({ ok: false, msg: "回款单ID无效" }, { status: 400 });
    }

    const result = await deletePaymentRecord(user.id, paymentRecordId);
    return NextResponse.json({ ok: true, msg: "回款单已删除", data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除回款单失败";
    console.error("删除回款单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const params = await context.params;
    const paymentRecordId = parsePaymentRecordId(params.id);
    if (!paymentRecordId) {
      return NextResponse.json({ ok: false, msg: "回款单ID无效" }, { status: 400 });
    }

    const action = req.nextUrl.searchParams.get("action");
    if (action !== "reverse") {
      return NextResponse.json({ ok: false, msg: "不支持的操作" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as { reason?: string | null } | null;
    const record = await reversePaymentRecord(user.id, paymentRecordId, body?.reason);
    return NextResponse.json({ ok: true, msg: "回款单已冲销", record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "冲销回款单失败";
    console.error("冲销回款单失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
