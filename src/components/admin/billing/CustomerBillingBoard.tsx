"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";

import CustomerInvoiceRecorder from "@/components/admin/billing/CustomerInvoiceRecorder";
import InvoiceRecordList from "@/components/admin/billing/InvoiceRecordList";
import type { BillingOverviewStat, CustomerBillSummary } from "@/lib/admin-billing";

type CustomerBillingBoardProps = {
  stats: BillingOverviewStat[];
  customers: CustomerBillSummary[];
};

function formatCurrency(value: number) {
  return `¥ ${value.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatInvoiceGap(requiredAmount: number, issuedAmount: number) {
  const gap = Math.round((requiredAmount - issuedAmount) * 100) / 100;
  if (gap >= 0) return formatCurrency(gap);
  return `多开 ${formatCurrency(Math.abs(gap))}`;
}

type SortKey = "unpaid" | "receivable" | "invoice" | "profit" | "count" | "name";

export default function CustomerBillingBoard({ stats, customers }: CustomerBillingBoardProps) {
  const [keyword, setKeyword] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("unpaid");
  const [expandedCustomer, setExpandedCustomer] = useState<string | null>(null);
  const [visibleInvoiceRecordsCustomer, setVisibleInvoiceRecordsCustomer] = useState<string | null>(
    null
  );

  function toggleCustomer(customerName: string) {
    setVisibleInvoiceRecordsCustomer(null);
    setExpandedCustomer((current) => (current === customerName ? null : customerName));
  }

  const filteredCustomers = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    const next = customers.filter((customer) => {
      if (!normalizedKeyword) return true;
      return (
        customer.customerName.toLowerCase().includes(normalizedKeyword) ||
        customer.contracts.some((contract) =>
          String(contract.contractNo || "")
            .toLowerCase()
            .includes(normalizedKeyword)
        )
      );
    });

    next.sort((a, b) => {
      if (sortKey === "name") {
        return a.customerName.localeCompare(b.customerName, "zh-CN");
      }
      if (sortKey === "receivable") return b.receivableAmount - a.receivableAmount;
      if (sortKey === "invoice") return b.salesInvoiceUnissuedAmount - a.salesInvoiceUnissuedAmount;
      if (sortKey === "profit") return b.netProfit - a.netProfit;
      if (sortKey === "count") return b.contractCount - a.contractCount;
      return b.unpaidAmount - a.unpaidAmount;
    });

    return next;
  }, [customers, keyword, sortKey]);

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
            <div className="text-base font-bold text-gray-900">客户汇总表</div>
            <div className="mt-1 text-sm text-gray-500">
              默认按未收货款倒序，先找重点客户，再展开明细。
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索客户 / 合同号"
              className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
            />
            <select
              value={sortKey}
              onChange={(event) => setSortKey(event.target.value as SortKey)}
              className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
            >
              <option value="unpaid">按未收货款</option>
              <option value="receivable">按应收货款</option>
              <option value="invoice">按未开发票</option>
              <option value="profit">按合同利润</option>
              <option value="count">按合同数</option>
              <option value="name">按客户名称</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[1120px] w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs font-bold text-gray-500">
              <tr>
                <th className="px-5 py-3">客户</th>
                <th className="px-5 py-3">合同数</th>
                <th className="px-5 py-3">应收货款</th>
                <th className="px-5 py-3">已收货款</th>
                <th className="px-5 py-3">未收货款</th>
                <th className="px-5 py-3">应开发票</th>
                <th className="px-5 py-3">已开发票</th>
                <th className="px-5 py-3">未开发票</th>
                <th className="px-5 py-3">合同利润</th>
                <th className="px-5 py-3">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredCustomers.map((customer) => {
                const expanded = expandedCustomer === customer.customerName;
                return (
                  <Fragment key={customer.customerName}>
                    <tr className="align-top text-gray-700">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-gray-900">{customer.customerName}</div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                        {customer.contractCount} 份
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                        {formatCurrency(customer.receivableAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-emerald-700">
                        {formatCurrency(customer.paidAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-red-600">
                        {formatCurrency(customer.unpaidAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums">
                        {formatCurrency(customer.salesInvoiceRequiredAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-emerald-700">
                        {formatCurrency(customer.salesInvoiceIssuedAmount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-amber-600">
                        {formatInvoiceGap(
                          customer.salesInvoiceRequiredAmount,
                          customer.salesInvoiceIssuedAmount
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-emerald-700">
                        {formatCurrency(customer.netProfit)}
                      </td>
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => toggleCustomer(customer.customerName)}
                          className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          {expanded ? "收起明细" : "展开明细"}
                        </button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr>
                        <td colSpan={10} className="bg-gray-50 px-5 py-4">
                          <div className="flex flex-col gap-4">
                            <CustomerInvoiceRecorder
                              customerName={customer.customerName}
                              existingInvoiceNos={customer.invoiceRecords.map(
                                (record) => record.invoiceNo
                              )}
                              onOpenChange={(nextOpen) =>
                                setVisibleInvoiceRecordsCustomer(
                                  nextOpen ? customer.customerName : null
                                )
                              }
                              ownerUserId={customer.ownerUserId}
                            />
                            {visibleInvoiceRecordsCustomer === customer.customerName ? (
                              <InvoiceRecordList
                                records={customer.invoiceRecords}
                                endpoint="/api/admin/billing/sales-invoices"
                                emptyText="该客户暂无开票登记记录。"
                                title="开票登记记录"
                                tone="emerald"
                              />
                            ) : null}

                            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
                              <table className="min-w-[860px] w-full text-left text-sm">
                                <thead className="bg-gray-50 text-xs font-bold text-gray-500">
                                  <tr>
                                    <th className="px-4 py-3">合同</th>
                                    <th className="px-4 py-3">应收货款</th>
                                    <th className="px-4 py-3">已收货款</th>
                                    <th className="px-4 py-3">未收货款</th>
                                    <th className="px-4 py-3">应开发票</th>
                                    <th className="px-4 py-3">未开发票</th>
                                    <th className="px-4 py-3">利润节点</th>
                                    <th className="px-4 py-3">更新</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                  {customer.contracts.map((contract) => (
                                    <tr key={contract.contractId} className="text-gray-700">
                                      <td className="px-4 py-3 font-semibold text-gray-900">
                                        <Link
                                          className="hover:text-emerald-700"
                                          href={`/admin/contracts/${contract.contractId}`}
                                        >
                                          {contract.contractNo}
                                        </Link>
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                                        {formatCurrency(contract.receivableAmount)}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                                        {formatCurrency(contract.paidAmount)}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-red-600">
                                        {formatCurrency(contract.unpaidAmount)}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                                        {formatCurrency(contract.salesInvoiceRequiredAmount)}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-amber-600">
                                        {formatInvoiceGap(
                                          contract.salesInvoiceRequiredAmount,
                                          contract.salesInvoiceIssuedAmount
                                        )}
                                      </td>
                                      <td className="px-4 py-3">
                                        <div className="whitespace-nowrap font-semibold tabular-nums text-emerald-700">
                                          {formatCurrency(contract.netProfit)}
                                        </div>
                                        {!contract.profitReady ? (
                                          <div className="mt-1 text-xs text-gray-400">
                                            待形成完整链路
                                          </div>
                                        ) : null}
                                      </td>
                                      <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                                        {contract.updatedAt}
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

        {filteredCustomers.length === 0 ? (
          <div className="border-t border-dashed border-gray-200 px-5 py-10 text-center text-sm text-gray-500">
            没有匹配到客户。
          </div>
        ) : null}
      </section>
    </>
  );
}
