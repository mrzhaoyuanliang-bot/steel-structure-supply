"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type SupplierInvoiceRecorderProps = {
  supplierName: string;
  ownerUserId: number | null;
};

export default function SupplierInvoiceRecorder({
  supplierName,
  ownerUserId,
}: SupplierInvoiceRecorderProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [invoiceNo, setInvoiceNo] = useState("");
  const [amount, setAmount] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [remark, setRemark] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerUserId) {
      setMessage("缺少账单归属账号，不能登记发票");
      return;
    }
    if (!amount.trim()) {
      setMessage("请填写收票金额");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/billing/purchase-invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerUserId,
          supplierName,
          invoiceNo,
          amount,
          invoiceDate,
          remark,
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; msg?: string } | null;
      if (!res.ok || !data?.ok) {
        setMessage(data?.msg || "登记收票失败");
        return;
      }
      setInvoiceNo("");
      setAmount("");
      setInvoiceDate("");
      setRemark("");
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full max-w-xl">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-9 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 px-3 text-sm font-semibold text-cyan-700 transition hover:bg-cyan-100"
      >
        登记收票
      </button>

      {open ? (
        <form
          onSubmit={handleSubmit}
          className="mt-3 grid gap-2 rounded-lg border border-cyan-100 bg-cyan-50/40 p-3 md:grid-cols-[1fr_1fr_1fr_auto]"
        >
          <input
            value={invoiceNo}
            onChange={(event) => setInvoiceNo(event.target.value)}
            placeholder="发票号"
            className="h-9 rounded-lg border border-cyan-100 bg-white px-3 text-sm outline-none"
          />
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="收票金额"
            inputMode="decimal"
            className="h-9 rounded-lg border border-cyan-100 bg-white px-3 text-sm outline-none"
          />
          <input
            value={invoiceDate}
            onChange={(event) => setInvoiceDate(event.target.value)}
            type="date"
            className="h-9 rounded-lg border border-cyan-100 bg-white px-3 text-sm outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-9 rounded-lg bg-cyan-600 px-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "保存中" : "保存"}
          </button>
          <input
            value={remark}
            onChange={(event) => setRemark(event.target.value)}
            placeholder="备注，可填写发票品名/规格"
            className="h-9 rounded-lg border border-cyan-100 bg-white px-3 text-sm outline-none md:col-span-4"
          />
          {message ? <div className="text-xs text-red-600 md:col-span-4">{message}</div> : null}
        </form>
      ) : null}
    </div>
  );
}
