import { useRouter } from "next/navigation";
import FlowProgress from "@/components/pipeline/FlowProgress";
import type { PipelineFlow } from "@/types/pipeline-flow";

type PipelinePaymentStatus = "UNPAID" | "PARTIAL" | "PAID" | "PENDING_SETTLEMENT";

type PipelineOrder = {
  id: string;
  contractId: number;
  customerName: string;
  contractNo: string;
  ownerPhone: string | null;
  totalReceivableAmount: number;
  paidAmount: number;
  shortfallAmount: number;
  unpaidAmount: number;
  overdueAmount: number;
  paymentStatus: PipelinePaymentStatus;
  currentStage: string;
  updatedAt: string;
  createdAt: string;
  sortTimestamp: number;
  priorityRank: number | null;
  flow: PipelineFlow;
};

type PipelineCardProps = {
  order: PipelineOrder;
};

const PAYMENT_STATUS_STYLES: Record<PipelinePaymentStatus, string> = {
  UNPAID: "border-rose-200 bg-rose-50 text-rose-700",
  PARTIAL: "border-amber-200 bg-amber-50 text-amber-700",
  PAID: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PENDING_SETTLEMENT: "border-slate-200 bg-slate-100 text-slate-600",
};

const PAYMENT_STATUS_LABELS: Record<PipelinePaymentStatus, string> = {
  UNPAID: "未收款",
  PARTIAL: "部分收款",
  PAID: "已收款",
  PENDING_SETTLEMENT: "未生成结算",
};

function formatCurrency(amount: number) {
  return `¥ ${amount.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export type { PipelineOrder, PipelinePaymentStatus };

export default function PipelineCard({ order }: PipelineCardProps) {
  const router = useRouter();
  const adminContractHref = `/admin/contracts/${order.flow.contractId || order.contractId}`;
  const currentActionLabel = order.unpaidAmount > 0 ? "进入催收" : "查看详情";
  const amountStats = [
    {
      label: "应收",
      value: formatCurrency(order.totalReceivableAmount),
      className: "text-slate-950",
    },
    {
      label: "实收",
      value: formatCurrency(order.paidAmount),
      className: "text-emerald-700",
    },
    ...(order.shortfallAmount > 0
      ? [
          {
            label: "抹零",
            value: formatCurrency(order.shortfallAmount),
            className: "text-amber-700",
          },
        ]
      : []),
    {
      label: "未收",
      value: formatCurrency(order.unpaidAmount),
      className: "text-rose-700",
    },
  ];
  const amountGridClass =
    amountStats.length >= 4 ? "mt-3 grid gap-2 lg:grid-cols-4" : "mt-3 grid gap-2 lg:grid-cols-3";

  return (
    <article className="overflow-visible rounded-[24px] border border-slate-200/80 bg-white px-5 py-4 shadow-[0_10px_26px_rgba(15,23,42,0.05)] transition-all duration-200 hover:border-amber-200 lg:px-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-black tracking-tight text-slate-950">
                  {order.customerName}
                </h3>
                {order.priorityRank ? (
                  <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                    催收优先级 #{order.priorityRank}
                  </span>
                ) : null}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm font-medium text-slate-500">
                <span>{order.contractNo}</span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
                  账号：{order.ownerPhone || "未绑定手机号"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={[
                  "inline-flex rounded-full border px-3.5 py-1.5 text-xs font-bold",
                  PAYMENT_STATUS_STYLES[order.paymentStatus],
                ].join(" ")}
              >
                {PAYMENT_STATUS_LABELS[order.paymentStatus]}
              </span>
              <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-3.5 py-1.5 text-xs font-bold text-sky-700">
                当前阶段：{order.currentStage}
              </span>
            </div>
          </div>

          <div className={amountGridClass}>
            {amountStats.map((stat) => (
              <div
                key={stat.label}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3"
              >
                <span className="text-xs font-semibold text-slate-500">{stat.label}</span>
                <span className={`whitespace-nowrap text-lg font-black ${stat.className}`}>
                  {stat.value}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
            <span>建单时间：{order.createdAt}</span>
            <span>最近更新：{order.updatedAt}</span>
            <span>逾期金额：{formatCurrency(order.overdueAmount)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => router.push(adminContractHref)}
          className="inline-flex h-10 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 px-5 text-sm font-semibold text-amber-800 transition hover:border-amber-300 hover:bg-amber-100"
        >
          {currentActionLabel}
        </button>
      </div>

      {order.flow.nextActions.length > 0 ? (
        <div className="mt-5 flex flex-wrap gap-2">
          {order.flow.nextActions.map((action) => (
            <button
              key={action.key}
              type="button"
              onClick={() => router.push(adminContractHref)}
              className="inline-flex h-9 items-center rounded-full border border-sky-200 bg-sky-50 px-4 text-sm font-semibold text-sky-700"
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}

      <FlowProgress
        flow={order.flow}
        variant="board"
        nodeHrefResolver={(node) =>
          node.state === "upcoming" || node.state === "optional" ? null : adminContractHref
        }
        className="mt-4 border-0 bg-transparent p-0 shadow-none"
      />
    </article>
  );
}
