import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toOptionalString(value: unknown) {
  const text = String(value ?? "").trim();
  return text || null;
}

function toPositiveAmount(value: unknown) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function parseDate(value: unknown) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const date = new Date(`${text}T00:00:00+08:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isMissingInvoiceTable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  return message.includes("purchase_invoice_records") || message.includes("doesn't exist");
}

async function assertAuthorizedOwner(ownerUserId: number) {
  const row = await prisma.userFeaturePermission.findFirst({
    where: { userId: ownerUserId, featureKey: "sales.documents", enabled: true },
    select: { userId: true },
  });
  return Boolean(row);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const ownerUserId = Number(body?.ownerUserId);
    const supplierName = toOptionalString(body?.supplierName);
    const amount = toPositiveAmount(body?.amount);

    if (!Number.isInteger(ownerUserId) || ownerUserId <= 0) {
      return NextResponse.json({ ok: false, msg: "缺少账单归属账号" }, { status: 400 });
    }
    if (!(await assertAuthorizedOwner(ownerUserId))) {
      return NextResponse.json({ ok: false, msg: "账单归属账号无销售单据权限" }, { status: 403 });
    }
    if (!supplierName) {
      return NextResponse.json({ ok: false, msg: "缺少供应商名称" }, { status: 400 });
    }
    if (amount == null) {
      return NextResponse.json({ ok: false, msg: "收票金额必须大于 0" }, { status: 400 });
    }

    await prisma.$executeRawUnsafe(
      `
        INSERT INTO purchase_invoice_records (
          user_id,
          supplier_name,
          invoice_no,
          invoice_date,
          amount,
          status,
          remark,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, 'RECEIVED', ?, NOW(), NOW())
      `,
      ownerUserId,
      supplierName,
      toOptionalString(body?.invoiceNo),
      parseDate(body?.invoiceDate),
      amount,
      toOptionalString(body?.remark)
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isMissingInvoiceTable(error)) {
      return NextResponse.json(
        { ok: false, msg: "采购发票记录表尚未创建，请先执行 SQL" },
        { status: 500 }
      );
    }
    console.error("登记采购发票失败:", error);
    return NextResponse.json({ ok: false, msg: "登记采购发票失败" }, { status: 500 });
  }
}
