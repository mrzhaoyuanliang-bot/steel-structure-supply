"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type CustomerInvoiceRecorderProps = {
  customerName: string;
  ownerUserId: number | null;
  existingInvoiceNos?: string[];
  onOpenChange?: (open: boolean) => void;
};

type BillingApiResponse = {
  ok?: boolean;
  msg?: string;
};

export default function CustomerInvoiceRecorder({
  customerName,
  existingInvoiceNos = [],
  onOpenChange,
  ownerUserId,
}: CustomerInvoiceRecorderProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [invoiceNo, setInvoiceNo] = useState("");
  const [amount, setAmount] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [remark, setRemark] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  function updateOpen(nextOpen: boolean) {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerUserId) {
      setMessage("缺少账单归属账号，不能登记发票");
      return;
    }
    if (!amount.trim()) {
      setMessage("请填写开票金额");
      return;
    }
    const normalizedInvoiceNo = invoiceNo.trim();
    if (
      normalizedInvoiceNo &&
      existingInvoiceNos.some(
        (item) => item.trim().toLowerCase() === normalizedInvoiceNo.toLowerCase()
      )
    ) {
      setMessage(`发票号 ${normalizedInvoiceNo} 已登记，请勿重复录入`);
      return;
    }
    const normalizedAmount = amount.trim().replace(/,/g, "");
    if (!Number.isFinite(Number(normalizedAmount)) || Number(normalizedAmount) <= 0) {
      setMessage("开票金额必须大于 0");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/billing/sales-invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerUserId,
          customerName,
          invoiceNo: normalizedInvoiceNo,
          amount: normalizedAmount,
          invoiceDate,
          remark,
        }),
      });
      const data = (await res.json().catch(() => null)) as BillingApiResponse | null;
      if (!res.ok || !data?.ok) {
        setMessage(data?.msg || "登记开票失败");
        return;
      }
      setInvoiceNo("");
      setAmount("");
      setInvoiceDate("");
      setRemark("");
      updateOpen(false);
      router.refresh();
    } catch (error) {
      console.error("登记开票请求失败:", error);
      setMessage("登记开票失败，请检查网络或稍后重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full max-w-xl">
      <button
        type="button"
        onClick={() => updateOpen(!open)}
        className="inline-flex h-9 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
      >
        登记开票
      </button>

      {open ? (
        <form
          noValidate
          onSubmit={handleSubmit}
          className="mt-3 grid gap-2 rounded-lg border border-emerald-100 bg-emerald-50/40 p-3 md:grid-cols-[1fr_1fr_1fr_auto]"
        >
          <input
            value={invoiceNo}
            onChange={(event) => setInvoiceNo(event.target.value)}
            placeholder="发票号"
            className="h-9 rounded-lg border border-emerald-100 bg-white px-3 text-sm outline-none"
          />
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="开票金额"
            inputMode="decimal"
            className="h-9 rounded-lg border border-emerald-100 bg-white px-3 text-sm outline-none"
          />
          <input
            value={invoiceDate}
            onChange={(event) => setInvoiceDate(event.target.value)}
            type="date"
            className="h-9 rounded-lg border border-emerald-100 bg-white px-3 text-sm outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-9 min-w-16 rounded-lg bg-emerald-600 px-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "保存中" : "保存"}
          </button>
          <input
            value={remark}
            onChange={(event) => setRemark(event.target.value)}
            placeholder="备注，可填写发票品名/规格"
            className="h-9 rounded-lg border border-emerald-100 bg-white px-3 text-sm outline-none md:col-span-4"
          />
          {message ? <div className="text-xs text-red-600 md:col-span-4">{message}</div> : null}
        </form>
      ) : null}
    </div>
  );
}
