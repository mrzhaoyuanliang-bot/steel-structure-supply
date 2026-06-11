"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import type { BillingInvoiceRecord } from "@/lib/admin-billing";

type InvoiceRecordListProps = {
  records: BillingInvoiceRecord[];
  endpoint: "/api/admin/billing/sales-invoices" | "/api/admin/billing/purchase-invoices";
  emptyText: string;
  title: string;
  tone: "emerald" | "cyan";
};

type ApiResponse = {
  ok?: boolean;
  msg?: string;
};

type EditingState = {
  id: number;
  ownerUserId: number;
  invoiceNo: string;
  amount: string;
  invoiceDate: string;
  remark: string;
};

function formatCurrency(value: number) {
  return `¥ ${value.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function normalizeAmount(value: string) {
  return value.trim().replace(/,/g, "");
}

export default function InvoiceRecordList({
  records,
  endpoint,
  emptyText,
  title,
  tone,
}: InvoiceRecordListProps) {
  const router = useRouter();
  const [items, setItems] = useState(records);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setItems(records);
    setEditing(null);
    setMessage("");
  }, [records]);

  const accent =
    tone === "emerald"
      ? {
          border: "border-emerald-200",
          text: "text-emerald-700",
          button: "bg-emerald-600 hover:bg-emerald-700",
        }
      : {
          border: "border-cyan-200",
          text: "text-cyan-700",
          button: "bg-cyan-600 hover:bg-cyan-700",
        };

  function startEdit(record: BillingInvoiceRecord) {
    setMessage("");
    setEditing({
      id: record.id,
      ownerUserId: record.ownerUserId,
      invoiceNo: record.invoiceNo,
      amount: String(record.amount || ""),
      invoiceDate: record.invoiceDate,
      remark: record.remark,
    });
  }

  async function saveEdit() {
    if (!editing) return;
    const amount = normalizeAmount(editing.amount);
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      setMessage("发票金额必须大于 0");
      return;
    }

    setSavingId(editing.id);
    setMessage("");
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...editing, amount }),
      });
      const data = (await res.json().catch(() => null)) as ApiResponse | null;
      if (!res.ok || !data?.ok) {
        setMessage(data?.msg || "修改发票记录失败");
        return;
      }
      router.refresh();
    } catch (error) {
      console.error("修改发票记录失败:", error);
      setMessage("修改发票记录失败，请检查网络或稍后重试");
    } finally {
      setSavingId(null);
    }
  }

  async function deleteRecord(record: BillingInvoiceRecord) {
    if (!window.confirm(`确认删除发票记录 ${record.invoiceNo || `#${record.id}`} 吗？`)) return;

    setSavingId(record.id);
    setMessage("");
    try {
      const res = await fetch(endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: record.id, ownerUserId: record.ownerUserId }),
      });
      const data = (await res.json().catch(() => null)) as ApiResponse | null;
      if (!res.ok || !data?.ok) {
        setMessage(data?.msg || "删除发票记录失败");
        return;
      }
      setItems((current) => current.filter((item) => item.id !== record.id));
      router.refresh();
    } catch (error) {
      console.error("删除发票记录失败:", error);
      setMessage("删除发票记录失败，请检查网络或稍后重试");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
        <div className="text-sm font-bold text-gray-900">{title}</div>
        <div className="text-xs text-gray-500">{items.length} 条</div>
      </div>

      <table className="min-w-[920px] w-full text-left text-sm">
        <thead className="bg-gray-50 text-xs font-bold text-gray-500">
          <tr>
            <th className="px-4 py-3">发票号</th>
            <th className="px-4 py-3">金额</th>
            <th className="px-4 py-3">日期</th>
            <th className="px-4 py-3">备注</th>
            <th className="px-4 py-3">登记时间</th>
            <th className="px-4 py-3">操作</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((record) => {
            const isEditing = editing?.id === record.id;
            return (
              <tr key={record.id} className="text-gray-700">
                <td className="px-4 py-3">
                  {isEditing ? (
                    <input
                      value={editing.invoiceNo}
                      onChange={(event) =>
                        setEditing((current) =>
                          current ? { ...current, invoiceNo: event.target.value } : current
                        )
                      }
                      className={`h-9 w-36 rounded-lg border ${accent.border} bg-white px-3 text-sm outline-none`}
                    />
                  ) : (
                    record.invoiceNo || "-"
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                  {isEditing ? (
                    <input
                      value={editing.amount}
                      onChange={(event) =>
                        setEditing((current) =>
                          current ? { ...current, amount: event.target.value } : current
                        )
                      }
                      inputMode="decimal"
                      className={`h-9 w-32 rounded-lg border ${accent.border} bg-white px-3 text-sm outline-none`}
                    />
                  ) : (
                    <span className={accent.text}>{formatCurrency(record.amount)}</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {isEditing ? (
                    <input
                      value={editing.invoiceDate}
                      onChange={(event) =>
                        setEditing((current) =>
                          current ? { ...current, invoiceDate: event.target.value } : current
                        )
                      }
                      type="date"
                      className={`h-9 rounded-lg border ${accent.border} bg-white px-3 text-sm outline-none`}
                    />
                  ) : (
                    record.invoiceDate || "-"
                  )}
                </td>
                <td className="px-4 py-3">
                  {isEditing ? (
                    <input
                      value={editing.remark}
                      onChange={(event) =>
                        setEditing((current) =>
                          current ? { ...current, remark: event.target.value } : current
                        )
                      }
                      className={`h-9 w-56 rounded-lg border ${accent.border} bg-white px-3 text-sm outline-none`}
                    />
                  ) : (
                    record.remark || "-"
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-gray-500">{record.createdAt}</td>
                <td className="px-4 py-3">
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingId === record.id}
                        onClick={saveEdit}
                        className={`h-8 min-w-14 rounded-lg px-3 text-xs font-semibold text-white disabled:opacity-60 ${accent.button}`}
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        disabled={savingId === record.id}
                        onClick={() => setEditing(null)}
                        className="h-8 min-w-14 rounded-lg border border-gray-200 px-3 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-60"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingId === record.id}
                        onClick={() => startEdit(record)}
                        className="h-8 min-w-14 rounded-lg border border-gray-200 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                      >
                        修改
                      </button>
                      <button
                        type="button"
                        disabled={savingId === record.id}
                        onClick={() => deleteRecord(record)}
                        className="h-8 min-w-14 rounded-lg border border-red-100 px-3 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                      >
                        删除
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {items.length === 0 ? (
        <div className="border-t border-dashed border-gray-200 px-4 py-6 text-sm text-gray-500">
          {emptyText}
        </div>
      ) : null}
      {message ? (
        <div className="border-t border-gray-100 px-4 py-3 text-xs text-red-600">{message}</div>
      ) : null}
    </div>
  );
}
