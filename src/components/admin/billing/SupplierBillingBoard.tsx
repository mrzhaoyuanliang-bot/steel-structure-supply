"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";

import type { BillingOverviewStat, SupplierBillSummary } from "@/lib/admin-billing";
import InvoiceRecordList from "@/components/admin/billing/InvoiceRecordList";
import SupplierInvoiceRecorder from "@/components/admin/billing/SupplierInvoiceRecorder";

type SupplierBillingBoardProps = {
  stats: BillingOverviewStat[];
  suppliers: SupplierBillSummary[];
};

function formatCurrency(value: number) {
  return `¥ ${value.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatInvoiceGap(requiredAmount: number, receivedAmount: number) {
  const gap = Math.round((requiredAmount - receivedAmount) * 100) / 100;
  if (gap >= 0) return formatCurrency(gap);
  return `多收 ${formatCurrency(Math.abs(gap))}`;
}

type SortKey = "unpaid" | "payable" | "invoice" | "count" | "name";

export default function SupplierBillingBoard({ stats, suppliers }: SupplierBillingBoardProps) {
  const [keyword, setKeyword] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("unpaid");
  const [expandedSupplier, setExpandedSupplier] = useState<string | null>(null);
  const [visibleInvoiceRecordsSupplier, setVisibleInvoiceRecordsSupplier] = useState<string | null>(
    null
  );

  function toggleSupplier(supplierName: string) {
    setVisibleInvoiceRecordsSupplier(null);
    setExpandedSupplier((current) => (current === supplierName ? null : supplierName));
  }

  const filteredSuppliers = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    const next = suppliers.filter((supplier) => {
      if (!normalizedKeyword) return true;
      return (
        supplier.supplierName.toLowerCase().includes(normalizedKeyword) ||
        supplier.purchases.some(
          (purchase) =>
            purchase.purchaseNo.toLowerCase().includes(normalizedKeyword) ||
            String(purchase.contractNo || "")
              .toLowerCase()
              .includes(normalizedKeyword)
        )
      );
    });

    next.sort((a, b) => {
      if (sortKey === "name") {
        return a.supplierName.localeCompare(b.supplierName, "zh-CN");
      }
      if (sortKey === "payable") return b.payableAmount - a.payableAmount;
      if (sortKey === "invoice") {
        return b.purchaseInvoiceUnreceivedAmount - a.purchaseInvoiceUnreceivedAmount;
      }
      if (sortKey === "count") return b.purchaseCount - a.purchaseCount;
      return b.unpaidAmount - a.unpaidAmount;
    });

    return next;
  }, [keyword, sortKey, suppliers]);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-7">
        {stats.map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-gray-100 bg-white p-3.5 shadow-sm"
          >
            <div className="text-xs font-semibold text-gray-500">{item.label}</div>
            <div
              className={[
                "mt-2 whitespace-nowrap text-sm font-semibold tabular-nums",
                item.tone === "emerald"
                  ? "text-emerald-700"
                  : item.tone === "danger"
                    ? "text-red-600"
                    : item.tone === "warning"
                      ? "text-amber-600"
                      : "text-gray-900",
              ].join(" ")}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      <section className="rounded-lg border border-gray-100 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-base font-bold text-gray-900">供应商汇总表</div>
            <div className="mt-1 text-sm text-gray-500">
              默认按未付货款倒序，先找重点供应商，再展开明细。
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索供应商 / 进货单 / 合同号"
              className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none focus:border-cyan-600"
            />
            <select
              value={sortKey}
              onChange={(event) => setSortKey(event.target.value as SortKey)}
              className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none focus:border-cyan-600"
            >
              <option value="unpaid">按未付货款</option>
              <option value="payable">按应付货款</option>
              <option value="invoice">按未收发票</option>
              <option value="count">按进货笔数</option>
              <option value="name">按供应商名称</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[1040px] w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs font-bold text-gray-500">
              <tr>
                <th className="px-5 py-3">供应商</th>
                <th className="px-5 py-3">进货笔数</th>
                <th className="px-5 py-3">应付货款</th>
                <th className="px-5 py-3">已付货款</th>
                <th className="px-5 py-3">未付货款</th>
                <th className="px-5 py-3">应收发票</th>
                <th className="px-5 py-3">已收发票</th>
                <th className="px-5 py-3">未收发票</th>
                <th className="px-5 py-3">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredSuppliers.map((supplier) => {
                const expanded = expandedSupplier === supplier.supplierName;
                return (
                  <Fragment key={supplier.supplierName}>
                    <tr className="align-top text-gray-700">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-gray-900">{supplier.supplierName}</div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                        {supplier.purchaseCount} 笔
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                        {formatCurrency(supplier.payableAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-emerald-700">
                        {formatCurrency(supplier.paidAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-red-600">
                        {formatCurrency(supplier.unpaidAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                        {formatCurrency(supplier.purchaseInvoiceRequiredAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-emerald-700">
                        {formatCurrency(supplier.purchaseInvoiceReceivedAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-amber-600">
                        {formatInvoiceGap(
                          supplier.purchaseInvoiceRequiredAmount,
                          supplier.purchaseInvoiceReceivedAmount
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => toggleSupplier(supplier.supplierName)}
                          className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          {expanded ? "收起明细" : "展开明细"}
                        </button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr>
                        <td colSpan={9} className="bg-gray-50 px-5 py-4">
                          <div className="flex flex-col gap-4">
                            <SupplierInvoiceRecorder
                              existingInvoiceNos={supplier.invoiceRecords.map(
                                (record) => record.invoiceNo
                              )}
                              onOpenChange={(nextOpen) =>
                                setVisibleInvoiceRecordsSupplier(
                                  nextOpen ? supplier.supplierName : null
                                )
                              }
                              supplierName={supplier.supplierName}
                              ownerUserId={supplier.ownerUserId}
                            />
                            {visibleInvoiceRecordsSupplier === supplier.supplierName ? (
                              <InvoiceRecordList
                                records={supplier.invoiceRecords}
                                endpoint="/api/admin/billing/purchase-invoices"
                                emptyText="该供应商暂无收票登记记录。"
                                title="收票登记记录"
                                tone="cyan"
                              />
                            ) : null}

                            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
                              <table className="min-w-[760px] w-full text-left text-sm">
                                <thead className="bg-gray-50 text-xs font-bold text-gray-500">
                                  <tr>
                                    <th className="px-4 py-3">进货单</th>
                                    <th className="px-4 py-3">关联合同</th>
                                    <th className="px-4 py-3">应付货款</th>
                                    <th className="px-4 py-3">已付货款</th>
                                    <th className="px-4 py-3">未付货款</th>
                                    <th className="px-4 py-3">更新</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                  {supplier.purchases.map((purchase) => (
                                    <tr key={purchase.purchaseOrderId} className="text-gray-700">
                                      <td className="px-4 py-3 font-semibold text-gray-900">
                                        {purchase.purchaseNo}
                                      </td>
                                      <td className="px-4 py-3">
                                        {purchase.contractId ? (
                                          <Link
                                            className="font-semibold text-gray-900 hover:text-cyan-700"
                                            href={`/admin/contracts/${purchase.contractId}`}
                                          >
                                            {purchase.contractNo || `合同 #${purchase.contractId}`}
                                          </Link>
                                        ) : (
                                          "—"
                                        )}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                                        {formatCurrency(purchase.payableAmount)}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                                        {formatCurrency(purchase.paidAmount)}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-red-600">
                                        {formatCurrency(purchase.unpaidAmount)}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                                        {purchase.updatedAt}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredSuppliers.length === 0 ? (
          <div className="border-t border-dashed border-gray-200 px-5 py-10 text-center text-sm text-gray-500">
            没有匹配到供应商。
          </div>
        ) : null}
      </section>
    </>
  );
}
