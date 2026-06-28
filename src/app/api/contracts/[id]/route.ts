// src/app/api/contracts/[id]/route.ts

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/getUserFromRequest";
import { WebsiteContractWriteBlockedError } from "@/lib/contract-write-access";
import {
  closeContract,
  deleteContract,
  getContractDetailById,
  reopenContract,
  updateContract,
} from "@/lib/contracts";
import { listHeldItemKeysByContract, listHeldItemUsageByContract } from "@/lib/hold-orders";
import { userHasFeaturePermission } from "@/lib/user-feature-permissions";
import type { UpdateContractPayload } from "@/types/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function assertContractPermission(userId: number) {
  const allowed = await userHasFeaturePermission(userId, "customer_quote_list");
  if (!allowed) {
    return NextResponse.json({ ok: false, msg: "当前账号未开通客户报价清单" }, { status: 403 });
  }
  return null;
}

function parseContractId(rawId: string) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertContractPermission(user.id);
    if (denied) return denied;

    const { id: rawId } = await context.params;
    const contractId = parseContractId(rawId);
    if (!contractId) {
      return NextResponse.json({ ok: false, msg: "合同编号无效" }, { status: 400 });
    }

    const order = await getContractDetailById(user.id, contractId);
    if (!order) {
      return NextResponse.json({ ok: false, msg: "合同不存在" }, { status: 404 });
    }

    const heldItemKeys = await listHeldItemKeysByContract(user.id, contractId);
    const heldItemUsages = await listHeldItemUsageByContract(user.id, contractId);
    return NextResponse.json({ ok: true, order, heldItemKeys, heldItemUsages });
  } catch (error) {
    console.error("获取合同详情失败:", error);
    return NextResponse.json({ ok: false, msg: "获取合同详情失败" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertContractPermission(user.id);
    if (denied) return denied;

    const { id: rawId } = await context.params;
    const contractId = parseContractId(rawId);
    if (!contractId) {
      return NextResponse.json({ ok: false, msg: "合同编号无效" }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as UpdateContractPayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, msg: "请求参数无效" }, { status: 400 });
    }

    const order = await updateContract(user.id, contractId, body);
    return NextResponse.json({ ok: true, msg: "合同已更新", order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新合同失败";
    console.error("更新合同失败:", error);
    return NextResponse.json(
      {
        ok: false,
        msg: message,
        code: error instanceof WebsiteContractWriteBlockedError ? error.code : "INVALID_REQUEST",
      },
      { status: error instanceof WebsiteContractWriteBlockedError ? error.status : 400 }
    );
  }
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertContractPermission(user.id);
    if (denied) return denied;

    const { id: rawId } = await context.params;
    const contractId = parseContractId(rawId);
    if (!contractId) {
      return NextResponse.json({ ok: false, msg: "合同编号无效" }, { status: 400 });
    }

    const action = req.nextUrl.searchParams.get("action");
    if (action === "close-contract") {
      const body = (await req.json().catch(() => ({}))) as {
        closeType?: "NORMAL" | "TOLERANCE" | "MANUAL_SHORT_CLOSE" | null;
        remark?: string | null;
      };
      const order = await closeContract(user.id, contractId, {
        closeType: body.closeType,
        remark: body.remark,
      });
      return NextResponse.json({ ok: true, msg: "合同已完结", order });
    }

    if (action === "reopen-contract") {
      const order = await reopenContract(user.id, contractId);
      return NextResponse.json({ ok: true, msg: "合同已撤销完结", order });
    }

    return NextResponse.json({ ok: false, msg: "不支持的操作" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "合同操作失败";
    console.error("合同操作失败:", error);
    return NextResponse.json({ ok: false, msg: message }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getUserFromRequest();
    if (!user?.id) {
      return NextResponse.json({ ok: false, msg: "未登录" }, { status: 401 });
    }

    const denied = await assertContractPermission(user.id);
    if (denied) return denied;

    const { id: rawId } = await context.params;
    const contractId = parseContractId(rawId);
    if (!contractId) {
      return NextResponse.json({ ok: false, msg: "合同编号无效" }, { status: 400 });
    }

    await deleteContract(user.id, contractId);
    return NextResponse.json({ ok: true, msg: "合同已删除" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除合同失败";
    console.error("删除合同失败:", error);
    return NextResponse.json(
      {
        ok: false,
        msg: message,
        code: error instanceof WebsiteContractWriteBlockedError ? error.code : "INVALID_REQUEST",
      },
      { status: error instanceof WebsiteContractWriteBlockedError ? error.status : 400 }
    );
  }
}
