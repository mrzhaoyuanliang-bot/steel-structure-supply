import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { getContractProfitSummary, saveContractProfitFees } from "@/lib/profits";
import type { ProfitFeeInput } from "@/types/profit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseId(value: string) {
  const id = Number(value || 0);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ contractId: string }> }
) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const params = await context.params;
    const contractId = parseId(params.contractId);
    if (!contractId) {
      return NextResponse.json({ ok: false, msg: "利润参数无效" }, { status: 400 });
    }

    const summary = await getContractProfitSummary(user.id, contractId);
    if (!summary) {
      return NextResponse.json({ ok: false, msg: "未找到利润测算" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    console.error("获取利润节点失败:", error);
    return NextResponse.json({ ok: false, msg: "获取利润节点失败" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ contractId: string }> }
) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const params = await context.params;
    const contractId = parseId(params.contractId);
    if (!contractId) {
      return NextResponse.json({ ok: false, msg: "利润参数无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      fees?: ProfitFeeInput[] | null;
    };

    await saveContractProfitFees(user.id, contractId, Array.isArray(body.fees) ? body.fees : []);
    const summary = await getContractProfitSummary(user.id, contractId);
    if (!summary) {
      return NextResponse.json({ ok: false, msg: "未找到利润测算" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : "保存利润费用失败";
    return NextResponse.json({ ok: false, msg: message }, { status: 500 });
  }
}
