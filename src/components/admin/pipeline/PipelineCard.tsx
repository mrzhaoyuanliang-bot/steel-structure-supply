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
  UNPAID: "未回款",
  PARTIAL: "部分回款",
  PAID: "已回款",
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
  const currentNode = order.flow.nodes.find((node) => node.key === order.flow.currentStageKey);
  const currentActionHref = currentNode?.href || `/favorites/contracts/${order.flow.contractId}`;
  const currentActionLabel = order.unpaidAmount > 0 ? "进入催收" : "查看详情";

  return (
    <article className="group overflow-hidden rounded-[32px] border border-slate-200/90 bg-[linear-gradient(180deg,#ffffff_0%,#f8fbff_100%)] p-6 shadow-[0_16px_40px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-1 hover:border-amber-200 hover:shadow-[0_24px_50px_rgba(15,23,42,0.10)] lg:p-7">
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-2xl font-black tracking-tight text-slate-950">
                  {order.customerName}
                </h3>
                {order.priorityRank ? (
                  <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                    催收优先级 #{order.priorityRank}
                  </span>
                ) : null}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-medium text-slate-500">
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

          <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_1fr_1.15fr]">
            <div className="rounded-[24px] border border-slate-200 bg-white px-5 py-4 shadow-[0_8px_24px_rgba(15,23,42,0.04)]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
                应收金额
              </div>
              <div className="mt-3 text-[28px] font-black leading-none tracking-tight text-slate-950">
                {formatCurrency(order.totalReceivableAmount)}
              </div>
            </div>
            <div className="rounded-[24px] border border-emerald-200 bg-emerald-50/70 px-5 py-4 shadow-[0_8px_24px_rgba(16,185,129,0.08)]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-600/80">
                已回款金额
              </div>
              <div className="mt-3 text-[28px] font-black leading-none tracking-tight text-emerald-700">
                {formatCurrency(order.paidAmount)}
              </div>
            </div>
            <div className="rounded-[24px] border border-rose-200 bg-[linear-gradient(135deg,rgba(255,241,242,1),rgba(255,247,237,1))] px-5 py-4 shadow-[0_10px_28px_rgba(244,63,94,0.12)]">
              <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-rose-600/80">
                未回款金额
              </div>
              <div className="mt-3 text-[32px] font-black leading-none tracking-tight text-rose-700">
                {formatCurrency(order.unpaidAmount)}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-500">
            <span>建单时间：{order.createdAt}</span>
            <span>最近更新：{order.updatedAt}</span>
            <span>逾期金额：{formatCurrency(order.overdueAmount)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => router.push(currentActionHref)}
          className="inline-flex h-11 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 px-5 text-sm font-semibold text-amber-800 transition hover:border-amber-300 hover:bg-amber-100"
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
              onClick={() => router.push(action.href)}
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
        className="mt-7 border-0 bg-slate-50/70 shadow-none"
      />
    </article>
  );
}
