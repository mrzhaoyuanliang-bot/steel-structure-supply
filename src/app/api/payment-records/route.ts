import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { createPaymentRecord, listPaymentRecordsByUser } from "@/lib/payment-records";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { CreatePaymentRecordPayload } from "@/types/payment-record";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function assertHoldOrderPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "favorites.hold_order");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通留货清单" }, { status: 403 });
  }
  return null;
}

function parsePositiveInt(value: string | null, fallback: number) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertHoldOrderPermission(user.id);
    if (denied) return denied;

    const result = await listPaymentRecordsByUser(user.id, {
      page: parsePositiveInt(req.nextUrl.searchParams.get("page"), 1),
      pageSize: parsePositiveInt(req.nextUrl.searchParams.get("pageSize"), 20),
      keyword: req.nextUrl.searchParams.get("keyword"),
      settlementOrderId:
        parsePositiveInt(req.nextUrl.searchParams.get("settlementOrderId"), 0) || null,
      contractId: parsePositiveInt(req.nextUrl.searchParams.get("contractId"), 0) || null,
    });

    return NextResponse.json({
      ok: true,
      items: result.items,
      pagination: {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
      },
    });
  } catch (error) {
    console.error("获取回款单列表失败:", error);
    return NextResponse.json({ ok: false, msg: "获取回款单列表失败" }, { status: 500 });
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

    const body = (await req.json().catch(() => null)) as CreatePaymentRecordPayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const record = await createPaymentRecord(user.id, body);
    return NextResponse.json({ ok: true, msg: "回款单创建成功", record });
  } catch (error) {
    const message = error instanceof Error ? error.message : "回款单创建失败";
    console.error("回款单创建失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}
