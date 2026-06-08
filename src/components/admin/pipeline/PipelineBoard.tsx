"use client";

import { useState } from "react";
import { AlertTriangle, ChevronDown, Search, Wallet } from "lucide-react";
import PipelineCard, {
  type PipelineOrder,
  type PipelinePaymentStatus,
} from "@/components/admin/pipeline/PipelineCard";

type SummaryStatTone = "neutral" | "emerald" | "danger" | "warning";

type SummaryStat = {
  label: string;
  value: string;
  tone: SummaryStatTone;
};

type FilterOption = {
  label: string;
  value: string;
};

type ContractListRow = {
  id: string;
  contractId: number;
  contractNo: string;
  customerName: string;
  ownerPhone: string | null;
  status: PipelinePaymentStatus;
  totalReceivableAmount: number;
  paidAmount: number;
  shortfallAmount: number;
  unpaidAmount: number;
  updatedAt: string;
  sortTimestamp: number;
};

type PipelineBoardProps = {
  topStats: SummaryStat[];
  allContractStats?: SummaryStat[];
  statusOptions: FilterOption[];
  inProgressOrders: PipelineOrder[];
  completedOrders: PipelineOrder[];
  waitingReceivableOrders: PipelineOrder[];
  contractList: ContractListRow[];
  authorizedAccountCount: number;
};

const TOP_STAT_STYLES: Record<SummaryStatTone, string> = {
  neutral: "border-slate-200 bg-white text-slate-950",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
  danger:
    "border-rose-200 bg-[linear-gradient(135deg,rgba(255,241,242,1),rgba(255,247,237,1))] text-rose-700",
  warning: "border-amber-200 bg-amber-50 text-amber-700",
};

const EMPTY_ALL_CONTRACT_STATS: SummaryStat[] = [
  { label: "总利润", value: "¥ 0.00", tone: "neutral" },
  { label: "应开发票", value: "¥ 0.00", tone: "neutral" },
  { label: "已开发票", value: "¥ 0.00", tone: "emerald" },
  { label: "未开发票", value: "¥ 0.00", tone: "warning" },
  { label: "应收发票", value: "¥ 0.00", tone: "neutral" },
  { label: "已收发票", value: "¥ 0.00", tone: "emerald" },
  { label: "未收发票", value: "¥ 0.00", tone: "warning" },
];

const PAYMENT_STATUS_LABELS: Record<PipelinePaymentStatus, string> = {
  UNPAID: "未收款",
  PARTIAL: "部分收款",
  PAID: "已收款",
  PENDING_SETTLEMENT: "未生成结算",
};

const PAYMENT_STATUS_STYLES: Record<PipelinePaymentStatus, string> = {
  UNPAID: "border-rose-200 bg-rose-50 text-rose-700",
  PARTIAL: "border-amber-200 bg-amber-50 text-amber-700",
  PAID: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PENDING_SETTLEMENT: "border-slate-200 bg-slate-100 text-slate-600",
};

function formatCurrency(amount: number) {
  return `¥ ${amount.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function matchesAmountRange(value: number, amountRange: string) {
  if (amountRange === "all") return true;
  if (amountRange === "0-50000") return value >= 0 && value < 50000;
  if (amountRange === "50000-200000") return value >= 50000 && value < 200000;
  if (amountRange === "200000+") return value >= 200000;
  return true;
}

export type { SummaryStat, SummaryStatTone };

export default function PipelineBoard({
  topStats,
  allContractStats,
  statusOptions,
  inProgressOrders,
  completedOrders,
  waitingReceivableOrders,
  contractList,
  authorizedAccountCount,
}: PipelineBoardProps) {
  const [searchKeyword, setSearchKeyword] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [amountRange, setAmountRange] = useState("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const displayAllContractStats = allContractStats?.length
    ? allContractStats
    : EMPTY_ALL_CONTRACT_STATS;

  const normalizedKeyword = searchKeyword.trim().toLowerCase();

  const matchesSearch = (order: {
    customerName: string;
    contractNo: string;
    ownerPhone: string | null;
  }) =>
    !normalizedKeyword ||
    order.customerName.toLowerCase().includes(normalizedKeyword) ||
    order.contractNo.toLowerCase().includes(normalizedKeyword) ||
    String(order.ownerPhone || "")
      .toLowerCase()
      .includes(normalizedKeyword);

  const matchesPaymentStatus = (orderStatus: PipelinePaymentStatus) =>
    paymentStatus === "all" || orderStatus === paymentStatus;

  const filteredWaitingReceivableOrders = waitingReceivableOrders.filter(
    (order) =>
      matchesSearch(order) &&
      matchesPaymentStatus(order.paymentStatus) &&
      matchesAmountRange(order.unpaidAmount, amountRange)
  );

  const filteredInProgressOrders = inProgressOrders.filter(
    (order) =>
      matchesSearch(order) &&
      matchesPaymentStatus(order.paymentStatus) &&
      matchesAmountRange(order.unpaidAmount, amountRange)
  );

  const filteredCompletedOrders = completedOrders.filter(
    (order) =>
      matchesSearch(order) &&
      matchesPaymentStatus(order.paymentStatus) &&
      matchesAmountRange(order.unpaidAmount, amountRange)
  );

  const filteredContractList = contractList.filter(
    (order) =>
      matchesSearch(order) &&
      matchesPaymentStatus(order.status) &&
      matchesAmountRange(order.unpaidAmount, amountRange)
  );
  const shouldShowWaitingReceivable = filteredWaitingReceivableOrders.length > 0;
  const shouldShowInProgress = filteredInProgressOrders.length > 0;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,#fff4eb_0%,#f8fbff_28%,#eef3f9_100%)] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <section className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-[linear-gradient(135deg,rgba(255,255,255,0.98),rgba(255,248,244,0.98))] p-6 shadow-[0_18px_48px_rgba(15,23,42,0.08)] lg:p-7">
          <div className="space-y-6">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
              <div className="max-w-3xl space-y-3">
                <p className="text-[11px] font-semibold tracking-[0.38em] text-amber-600">
                  RECEIVABLE COMMAND
                </p>
                <div>
                  <h1 className="text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
                    收款驱动看板
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                    用结算单真实应收、实收、抹零和未收金额重新组织交易流程。第一眼先看钱，再看流程。
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-sm text-slate-500">
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 font-semibold text-amber-700">
                  <Wallet className="h-4 w-4" />
                  已授权账号 {authorizedAccountCount} 个
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700">
                  <AlertTriangle className="h-4 w-4" />
                  优先处理未收款金额最高的订单
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
              {topStats.map((stat) => (
                <div
                  key={stat.label}
                  className={[
                    "rounded-[18px] border px-4 py-4 shadow-[0_10px_22px_rgba(15,23,42,0.04)]",
                    TOP_STAT_STYLES[stat.tone],
                  ].join(" ")}
                >
                  <div className="text-[11px] font-semibold tracking-[0.14em] opacity-70">
                    {stat.label}
                  </div>
                  <div className="mt-2 whitespace-nowrap text-xl font-semibold tabular-nums tracking-tight">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 border-t border-slate-200/70 pt-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.28em] text-slate-400">
                  ALL CONTRACTS
                </p>
                <h2 className="mt-1 text-lg font-black tracking-tight text-slate-900">
                  所有合同统计
                </h2>
              </div>
              <p className="text-xs font-medium text-slate-400">发票按当前已登记字段汇总</p>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              {displayAllContractStats.map((stat) => (
                <div
                  key={stat.label}
                  className={[
                    "rounded-[16px] border px-3.5 py-3 shadow-[0_8px_18px_rgba(15,23,42,0.04)]",
                    TOP_STAT_STYLES[stat.tone],
                  ].join(" ")}
                >
                  <div className="text-[10px] font-semibold tracking-[0.12em] opacity-70">
                    {stat.label}
                  </div>
                  <div className="mt-1.5 whitespace-nowrap text-sm font-semibold tabular-nums tracking-tight">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-[28px] border border-slate-200/80 bg-white/90 p-4 shadow-[0_12px_28px_rgba(15,23,42,0.04)] backdrop-blur">
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1.2fr)_220px_220px]">
            <label className="flex h-11 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/90 px-4">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={searchKeyword}
                onChange={(event) => setSearchKeyword(event.target.value)}
                placeholder="搜索客户、合同号、账号手机号"
                className="w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
              />
            </label>

            <select
              value={paymentStatus}
              onChange={(event) => setPaymentStatus(event.target.value)}
              className="h-11 rounded-2xl border border-slate-200 bg-slate-50/90 px-4 text-sm text-slate-700 outline-none"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <select
              value={amountRange}
              onChange={(event) => setAmountRange(event.target.value)}
              className="h-11 rounded-2xl border border-slate-200 bg-slate-50/90 px-4 text-sm text-slate-700 outline-none"
            >
              <option value="all">全部金额区间</option>
              <option value="0-50000">未收款 5 万以下</option>
              <option value="50000-200000">未收款 5 万 - 20 万</option>
              <option value="200000+">未收款 20 万以上</option>
            </select>
          </div>
        </section>

        {shouldShowWaitingReceivable ? (
          <section className="rounded-[26px] border border-rose-200/80 bg-[linear-gradient(180deg,rgba(255,255,255,0.98),rgba(255,245,245,0.96))] p-5 shadow-[0_16px_36px_rgba(244,63,94,0.08)]">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.28em] text-rose-500">
                  COLLECTION PRIORITY
                </p>
                <h2 className="mt-1.5 text-xl font-black tracking-tight text-slate-950">
                  待收款订单
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  只显示未收款或部分收款订单，按未收款金额从高到低排序。
                </p>
              </div>
              <span className="rounded-full border border-rose-200 bg-white px-3 py-1 text-sm font-semibold text-rose-700">
                {filteredWaitingReceivableOrders.length} 条
              </span>
            </div>

            <div className="mt-5 overflow-hidden rounded-[24px] border border-rose-100 bg-white">
              <div className="divide-y divide-rose-50">
                {filteredWaitingReceivableOrders.map((order) => (
                  <div
                    key={order.id}
                    className="grid gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1.2fr)_repeat(5,minmax(0,0.7fr))]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-sm font-bold text-slate-950">{order.customerName}</div>
                        {order.priorityRank ? (
                          <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                            #{order.priorityRank}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 text-sm text-slate-500">
                        {order.contractNo} · 账号 {order.ownerPhone || "未绑定手机号"}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-400">应收金额</div>
                      <div className="mt-1 whitespace-nowrap text-sm font-semibold tabular-nums text-slate-900">
                        {formatCurrency(order.totalReceivableAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-emerald-500">实收款</div>
                      <div className="mt-1 whitespace-nowrap text-sm font-semibold tabular-nums text-emerald-700">
                        {formatCurrency(order.paidAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-amber-500">抹零核销</div>
                      <div className="mt-1 whitespace-nowrap text-sm font-semibold tabular-nums text-amber-700">
                        {formatCurrency(order.shortfallAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-rose-500">未收款</div>
                      <div className="mt-1 whitespace-nowrap text-sm font-semibold tabular-nums text-rose-700">
                        {formatCurrency(order.unpaidAmount)}
                      </div>
                    </div>
                    <div className="flex items-center lg:justify-end">
                      <span
                        className={[
                          "inline-flex rounded-full border px-3 py-1 text-xs font-bold",
                          PAYMENT_STATUS_STYLES[order.paymentStatus],
                        ].join(" ")}
                      >
                        {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {shouldShowInProgress ? (
          <section className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.28em] text-sky-600">
                  ACTIVE COLLECTIONS
                </p>
                <h2 className="mt-1.5 text-xl font-black tracking-tight text-slate-950">
                  进行中订单
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  每张订单都直接展示应收、实收、抹零、未收和收款状态。
                </p>
              </div>
              <span className="rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-sm font-semibold text-sky-700">
                {filteredInProgressOrders.length} 条
              </span>
            </div>

            <div className="grid gap-4">
              {filteredInProgressOrders.map((order) => (
                <PipelineCard key={order.id} order={order} />
              ))}
            </div>
          </section>
        ) : null}

        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.28em] text-sky-600">
                CONTRACT LIST
              </p>
              <h2 className="mt-1.5 text-xl font-black tracking-tight text-slate-950">合同列表</h2>
              <p className="mt-2 text-sm text-slate-500">
                合同列表也统一展示账号归属和收款金额结构。
              </p>
            </div>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-sm font-semibold text-slate-700">
              {filteredContractList.length} 条
            </span>
          </div>

          <div className="overflow-hidden rounded-[28px] border border-slate-200/90 bg-white shadow-[0_12px_28px_rgba(15,23,42,0.04)]">
            {filteredContractList.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {filteredContractList.map((contract) => (
                  <div
                    key={contract.id}
                    className="flex flex-col gap-4 px-6 py-5 xl:flex-row xl:items-center xl:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="text-base font-bold text-slate-950">
                          {contract.contractNo}
                        </div>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
                          账号：{contract.ownerPhone || "未绑定手机号"}
                        </span>
                        <span
                          className={[
                            "rounded-full border px-3 py-1 text-xs font-bold",
                            PAYMENT_STATUS_STYLES[contract.status],
                          ].join(" ")}
                        >
                          {PAYMENT_STATUS_LABELS[contract.status]}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-4 text-sm text-slate-500">
                        <span>客户：{contract.customerName}</span>
                        <span className="whitespace-nowrap tabular-nums">
                          应收：{formatCurrency(contract.totalReceivableAmount)}
                        </span>
                        <span className="whitespace-nowrap tabular-nums">
                          实收：{formatCurrency(contract.paidAmount)}
                        </span>
                        <span className="whitespace-nowrap tabular-nums text-amber-600">
                          抹零：{formatCurrency(contract.shortfallAmount)}
                        </span>
                        <span className="whitespace-nowrap font-medium tabular-nums text-rose-600">
                          未收：{formatCurrency(contract.unpaidAmount)}
                        </span>
                        <span>更新时间：{contract.updatedAt}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        window.open(`/admin/contracts/${contract.contractId}`, "_blank")
                      }
                      className="inline-flex h-10 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700 transition hover:border-sky-200 hover:bg-sky-50"
                    >
                      查看合同
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-6 py-10 text-center text-sm text-slate-400">
                当前没有可展示的合同
              </div>
            )}
          </div>
        </section>

        <section className="rounded-[28px] border border-dashed border-slate-200 bg-white/75 p-5 shadow-[0_8px_24px_rgba(15,23,42,0.03)]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.24em] text-slate-400">ARCHIVE</p>
              <h2 className="mt-2 text-lg font-bold text-slate-700">已收款订单</h2>
              <p className="mt-1 text-sm text-slate-400">已收款完成的订单会归档到这里</p>
            </div>

            <button
              type="button"
              onClick={() => setShowCompleted((current) => !current)}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600"
            >
              {showCompleted ? "收起列表" : "展开列表"}
              <ChevronDown className={["h-4 w-4", showCompleted ? "rotate-180" : ""].join(" ")} />
            </button>
          </div>

          {showCompleted ? (
            <div className="mt-4 grid gap-4">
              {filteredCompletedOrders.length > 0 ? (
                filteredCompletedOrders.map((order) => (
                  <PipelineCard key={order.id} order={order} />
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                  当前筛选条件下没有已收款订单
                </div>
              )}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
