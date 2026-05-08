// src/app/(site)/favorites/contracts/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, Eye, FileText, Loader2, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import FlowProgress from "@/components/pipeline/FlowProgress";
import { Button } from "@/components/ui/button";
import {
  formatContractAmount,
  formatContractDate,
  formatContractWeight,
  getContractStatusLabel,
} from "@/lib/contract-format";
import type { ContractListRow } from "@/types/contract";
import type { PipelineFlow } from "@/types/pipeline-flow";

type InProgressContract = {
  id: string;
  customerName: string;
  contractNo: string;
  amount: string;
  updatedAt: string;
  currentStage: string;
  flow: PipelineFlow;
};

export default function ContractsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<ContractListRow[]>([]);
  const [inProgressContracts, setInProgressContracts] = useState<InProgressContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const isDeletingSelected = selectedId !== null && deletingId === selectedId;

  const loadRows = useCallback(async () => {
    try {
      setLoading(true);
      const query = keyword.trim() ? `?keyword=${encodeURIComponent(keyword.trim())}` : "";
      const [contractsRes, pipelineRes] = await Promise.all([
        fetch(`/api/contracts${query}`, { cache: "no-store" }),
        fetch("/api/pipeline-board", { cache: "no-store" }),
      ]);
      if (contractsRes.status === 401) {
        router.replace("/favorites");
        return;
      }
      if (contractsRes.status === 403) {
        toast.error("当前账号未开通客户报价清单");
        router.replace("/favorites");
        return;
      }
      const contractsJson = await contractsRes.json().catch(() => ({}));
      const pipelineJson = await pipelineRes.json().catch(() => ({}));
      setRows(
        contractsJson?.ok && Array.isArray(contractsJson?.items)
          ? (contractsJson.items as ContractListRow[])
          : []
      );
      setInProgressContracts(
        pipelineJson?.ok && Array.isArray(pipelineJson?.inProgressOrders)
          ? (pipelineJson.inProgressOrders as InProgressContract[])
          : []
      );
    } catch {
      setRows([]);
      setInProgressContracts([]);
    } finally {
      setLoading(false);
    }
  }, [keyword, router]);

  useEffect(() => {
    if (rows.length === 0) {
      setSelectedId(null);
      return;
    }
    setSelectedId((current) => {
      if (current && rows.some((row) => row.id === current)) return current;
      return rows[0]?.id ?? null;
    });
  }, [rows]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const handleDelete = async (id: number) => {
    if (deletingId === id) return;
    if (!window.confirm("确认删除这份合同吗？删除后不可恢复。")) return;
    try {
      setDeletingId(id);
      const res = await fetch(`/api/contracts/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.ok === false) {
        throw new Error(json?.msg || "删除失败");
      }
      toast.success("合同已删除");
      setRows((prev) => prev.filter((row) => row.id !== id));
      setSelectedId((current) => (current === id ? null : current));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 pb-32 md:pb-16">
      <div className="border-b border-gray-200 bg-white">
        <div className="gxt-container px-4 py-6 md:px-8">
          <div className="space-y-3 md:hidden">
            <div>
              <h1 className="text-2xl font-extrabold text-gray-900">合同单</h1>
              <div className="mt-1 text-sm text-gray-500">查看合同进度、金额和后续单据流转。</div>
            </div>
          </div>
          <div className="hidden items-center justify-between gap-3 md:flex">
            <h1 className="text-3xl font-extrabold text-gray-900">合同单</h1>
            <div className="flex gap-3">
              <Button
                asChild
                variant="outline"
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                <Link href="/favorites/contracts/create">
                  <Plus className="mr-1 h-3 w-3" />
                  新建合同
                </Link>
              </Button>
              <Button
                variant="outline"
                onClick={() => router.push("/me/sales-documents")}
                className="h-8 rounded-full px-3 text-xs font-semibold"
              >
                <ChevronLeft className="mr-1 h-3 w-3" />
                返回销售单据
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="gxt-container px-4 py-6 md:px-8">
        {(loading || inProgressContracts.length > 0) && (
          <section className="mb-5 space-y-4">
            {inProgressContracts.length > 0 && (
              <div className="flex justify-end">
                <div className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  未完成合同：{inProgressContracts.length}
                </div>
              </div>
            )}

            {loading ? (
              <div className="flex items-center gap-3 rounded-3xl border border-gray-200 bg-white px-5 py-8 text-sm text-gray-500 shadow-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在加载未完成进度...
              </div>
            ) : (
              <div className="space-y-5">
                {inProgressContracts.map((item) => (
                  <FlowProgress
                    key={item.id}
                    flow={item.flow}
                    header={
                      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div className="min-w-0 space-y-2">
                          <div className="text-base font-bold text-gray-900">{item.contractNo}</div>
                          <div className="flex flex-wrap gap-3 text-sm text-gray-500">
                            <span>客户：{item.customerName}</span>
                            <span>{item.amount}</span>
                            <span>当前阶段：{item.currentStage}</span>
                            <span>更新时间：{item.updatedAt}</span>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() =>
                            router.push(`/favorites/contracts/${item.flow.contractId}`)
                          }
                          className="h-9 rounded-full px-4 text-sm font-semibold"
                        >
                          查看合同
                        </Button>
                      </div>
                    }
                  />
                ))}
              </div>
            )}
          </section>
        )}

        <div className="mb-4 rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索合同编号 / 客户 / 需方"
              className="h-11 flex-1 rounded-2xl border border-gray-200 px-4 text-sm outline-none focus:border-gray-900"
            />
            <Button
              onClick={() => void loadRows()}
              className="h-11 rounded-full px-5 text-sm font-semibold"
            >
              查询
            </Button>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="p-4 md:p-5">
            {loading ? (
              <div className="flex items-center justify-center gap-3 py-16 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                正在加载合同...
              </div>
            ) : rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-12 text-center text-sm text-gray-400">
                暂无合同单。
              </div>
            ) : (
              <>
                <div className="space-y-3 md:hidden">
                  {rows.map((row) => {
                    const customerName = row.customerName || row.buyerName || "—";
                    const buyerName = row.buyerName || "—";
                    const signDate = formatContractDate(row.signDate);
                    const totalWeight = formatContractWeight(row.totalWeight) || "—";
                    const totalAmount = formatContractAmount(row.totalAmount) || "—";
                    const statusLabel = getContractStatusLabel(row.status);

                    const isSelected = row.id === selectedId;

                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => setSelectedId(row.id)}
                        className={`w-full rounded-2xl border bg-white p-4 text-left shadow-sm transition ${
                          isSelected
                            ? "border-gray-950 ring-2 ring-gray-950/10"
                            : "border-gray-200 active:border-gray-400"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate text-base font-bold text-gray-900">
                              {row.contractNo}
                            </div>
                            <div className="mt-1 text-sm text-gray-500">{customerName}</div>
                          </div>
                          <span className="shrink-0 rounded-full border border-gray-200 px-2.5 py-1 text-xs font-bold text-gray-700">
                            {statusLabel}
                          </span>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                          <div className="rounded-2xl bg-gray-50 px-3 py-2">
                            <div className="text-[11px] text-gray-500">签订日期</div>
                            <div className="mt-1 font-medium text-gray-900">{signDate}</div>
                          </div>
                          <div className="rounded-2xl bg-gray-50 px-3 py-2">
                            <div className="text-[11px] text-gray-500">需方</div>
                            <div className="mt-1 font-medium text-gray-900">{buyerName}</div>
                          </div>
                          <div className="rounded-2xl bg-gray-50 px-3 py-2">
                            <div className="text-[11px] text-gray-500">总重量</div>
                            <div className="mt-1 font-medium text-gray-900">{totalWeight}</div>
                          </div>
                          <div className="rounded-2xl bg-gray-50 px-3 py-2">
                            <div className="text-[11px] text-gray-500">总金额</div>
                            <div className="mt-1 font-semibold text-gray-900">{totalAmount}</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 md:block">
                  <table className="min-w-[1160px] table-fixed border-collapse text-sm text-gray-700">
                    <colgroup>
                      <col style={{ width: "180px" }} />
                      <col style={{ width: "140px" }} />
                      <col style={{ width: "120px" }} />
                      <col style={{ width: "220px" }} />
                      <col style={{ width: "120px" }} />
                      <col style={{ width: "160px" }} />
                      <col style={{ width: "100px" }} />
                      <col style={{ width: "120px" }} />
                    </colgroup>
                    <thead className="bg-slate-100 text-sm font-semibold text-slate-700">
                      <tr className="border-b border-slate-200">
                        <th className="h-12 px-4 text-left">合同编号</th>
                        <th className="h-12 px-4 text-left">客户</th>
                        <th className="h-12 px-4 text-left">签订日期</th>
                        <th className="h-12 px-4 text-left">需方</th>
                        <th className="h-12 px-4 text-right">总重量</th>
                        <th className="h-12 px-4 text-right">总金额</th>
                        <th className="h-12 px-4 text-center">状态</th>
                        <th className="h-12 px-4 text-center">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        const customerName = row.customerName || row.buyerName || "—";
                        const buyerName = row.buyerName || "—";
                        const signDate = formatContractDate(row.signDate);
                        const totalWeight = formatContractWeight(row.totalWeight) || "—";
                        const totalAmount = formatContractAmount(row.totalAmount) || "—";
                        const statusLabel = getContractStatusLabel(row.status);

                        return (
                          <tr
                            key={row.id}
                            className="h-16 border-b border-slate-200 last:border-b-0 transition-colors hover:bg-slate-50"
                          >
                            <td className="px-4 align-middle">
                              <div
                                className="truncate text-base font-bold text-gray-900"
                                title={row.contractNo}
                              >
                                {row.contractNo}
                              </div>
                            </td>
                            <td className="px-4 align-middle">
                              <div className="truncate text-gray-600" title={customerName}>
                                {customerName}
                              </div>
                            </td>
                            <td className="px-4 align-middle text-left">
                              <div
                                className="truncate whitespace-nowrap text-gray-600"
                                title={signDate}
                              >
                                {signDate}
                              </div>
                            </td>
                            <td className="px-4 align-middle">
                              <div className="truncate text-gray-600" title={buyerName}>
                                {buyerName}
                              </div>
                            </td>
                            <td className="px-4 text-right align-middle">
                              <div
                                className="truncate whitespace-nowrap tabular-nums"
                                title={totalWeight}
                              >
                                {totalWeight}
                              </div>
                            </td>
                            <td className="px-4 text-right align-middle">
                              <div
                                className="truncate whitespace-nowrap font-semibold tabular-nums text-gray-900"
                                title={totalAmount}
                              >
                                {totalAmount}
                              </div>
                            </td>
                            <td className="px-4 text-center align-middle">
                              <span
                                className="inline-flex max-w-full items-center justify-center truncate rounded-full border border-gray-200 px-2.5 py-1 text-xs font-bold text-gray-700"
                                title={statusLabel}
                              >
                                {statusLabel}
                              </span>
                            </td>
                            <td className="px-4 align-middle">
                              <div className="flex items-center justify-center gap-2 whitespace-nowrap">
                                <Button
                                  asChild
                                  variant="outline"
                                  className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold"
                                >
                                  <Link href={`/favorites/contracts/${row.id}`}>查看</Link>
                                </Button>
                                <Button
                                  variant="outline"
                                  onClick={() => void handleDelete(row.id)}
                                  disabled={deletingId === row.id}
                                  className="h-8 shrink-0 rounded-full border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
                                >
                                  {deletingId === row.id ? "删除中..." : "删除"}
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-[16px] border border-gray-200 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-4 items-center gap-2">
          <button
            type="button"
            onClick={() => router.push("/favorites/contracts/create")}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
          >
            <Plus className="h-[22px] w-[22px]" />
            <span>新建</span>
          </button>
          <button
            type="button"
            onClick={() => selectedId && router.push(`/favorites/contracts/${selectedId}`)}
            disabled={!selectedId}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950 disabled:text-gray-300"
          >
            <Eye className="h-[22px] w-[22px]" />
            <span>查看</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/me/sales-documents")}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-gray-950"
          >
            <FileText className="h-[22px] w-[22px]" />
            <span>单据</span>
          </button>
          <button
            type="button"
            onClick={() => selectedId && void handleDelete(selectedId)}
            disabled={!selectedId || isDeletingSelected}
            className="flex flex-col items-center gap-1.5 text-xs font-medium text-red-600 disabled:text-red-300"
          >
            {isDeletingSelected ? (
              <Loader2 className="h-[22px] w-[22px] animate-spin" />
            ) : (
              <Trash2 className="h-[22px] w-[22px]" />
            )}
            <span>{isDeletingSelected ? "删除中" : "删除"}</span>
          </button>
        </div>
        <div className="mx-auto mt-3.5 h-1.5 w-32 rounded-full bg-black" />
      </div>
    </main>
  );
}
