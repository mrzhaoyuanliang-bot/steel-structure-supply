"use client";

import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import type { PipelineFlow, PipelineNodeState } from "@/types/pipeline-flow";

type FlowProgressProps = {
  flow: PipelineFlow;
  className?: string;
};

const NODE_STYLES: Record<
  PipelineNodeState,
  { dot: string; text: string; line: string; tag: string }
> = {
  completed: {
    dot: "border-emerald-500 bg-emerald-500 text-white shadow-[0_0_0_6px_rgba(16,185,129,0.12)]",
    text: "text-emerald-700",
    line: "bg-emerald-500",
    tag: "bg-emerald-50 text-emerald-700",
  },
  current: {
    dot: "border-amber-400 bg-amber-300 text-amber-950 shadow-[0_0_0_8px_rgba(251,191,36,0.16)]",
    text: "text-amber-800",
    line: "bg-gradient-to-r from-amber-300 via-amber-200 to-slate-200",
    tag: "bg-amber-50 text-amber-800",
  },
  upcoming: {
    dot: "border-slate-300 bg-white text-slate-500",
    text: "text-slate-500",
    line: "bg-slate-300/80",
    tag: "bg-slate-100 text-slate-600",
  },
  skipped: {
    dot: "border-slate-300 bg-slate-100 text-slate-400",
    text: "text-slate-400",
    line: "bg-slate-300/40",
    tag: "bg-slate-100 text-slate-500",
  },
  optional: {
    dot: "border-slate-200 bg-white text-slate-300",
    text: "text-slate-300",
    line: "bg-slate-200/70",
    tag: "bg-slate-50 text-slate-400",
  },
  warning: {
    dot: "border-rose-400 bg-rose-400 text-white shadow-[0_0_0_6px_rgba(244,63,94,0.12)]",
    text: "text-rose-700",
    line: "bg-rose-400",
    tag: "bg-rose-50 text-rose-700",
  },
};

const STATE_TEXT: Record<PipelineNodeState, string> = {
  completed: "已生成",
  current: "当前",
  upcoming: "未开始",
  skipped: "已跳过",
  optional: "可选未走",
  warning: "异常",
};

export default function FlowProgress({ flow, className }: FlowProgressProps) {
  const router = useRouter();

  return (
    <section
      className={[
        "rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm",
        className || "",
      ].join(" ")}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="text-xs font-semibold tracking-[0.22em] text-sky-600">FLOW</div>
          <div className="mt-2 text-lg font-bold text-gray-900">当前链路：{flow.summaryText}</div>
          {flow.paymentProgress != null ? (
            <div className="mt-3 max-w-[320px]">
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-gray-500">
                <span>回款进度</span>
                <span>{flow.paymentProgressText}</span>
              </div>
              <div className="h-2 rounded-full bg-gray-100">
                <div
                  className="h-2 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300"
                  style={{ width: `${Math.max(0, Math.min(100, flow.paymentProgress))}%` }}
                />
              </div>
              {flow.paymentStatusLabel ? (
                <div className="mt-1 text-xs text-gray-500">
                  {flow.paymentStatusLabel}
                  {flow.paymentCompletionTag ? ` · ${flow.paymentCompletionTag}` : ""}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="inline-flex rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
          当前节点：{flow.currentStageLabel}
        </div>
      </div>

      <div className="mt-6 overflow-x-auto pb-1">
        <div className="flex min-w-[760px] items-start">
          {flow.nodes.map((node, index) => {
            const styles = NODE_STYLES[node.state];
            return (
              <div key={node.key} className="flex min-w-[102px] flex-1 items-start">
                <button
                  type="button"
                  onClick={() => {
                    if (node.href) {
                      router.push(node.href);
                      return;
                    }
                    toast(node.hint || "该环节尚未生成");
                  }}
                  className={[
                    "group flex flex-col items-center text-center outline-none",
                    node.isClickable ? "cursor-pointer" : "cursor-not-allowed",
                  ].join(" ")}
                >
                  <div
                    className={[
                      "relative flex h-10 w-10 items-center justify-center rounded-full border-2 text-xs font-bold transition-all",
                      node.isClickable
                        ? "group-hover:scale-[1.04] group-hover:shadow-[0_0_0_8px_rgba(148,163,184,0.10)]"
                        : "",
                      styles.dot,
                    ].join(" ")}
                  >
                    {node.state === "completed" ? "✓" : <span className="h-2.5 w-2.5 rounded-full bg-current" />}
                  </div>
                  <span
                    className={[
                      "mt-3 text-sm font-semibold leading-tight transition-colors",
                      node.isClickable ? "group-hover:text-slate-900" : "",
                      styles.text,
                    ].join(" ")}
                  >
                    {node.label}
                  </span>
                  <span className={["mt-2 rounded-full px-2.5 py-1 text-[11px] font-medium", styles.tag].join(" ")}>
                    {STATE_TEXT[node.state]}
                  </span>
                </button>

                {index < flow.nodes.length - 1 ? (
                  <div className="relative mx-3 mt-5 flex-1">
                    <div className="h-[3px] rounded-full bg-slate-200" />
                    <div className={["absolute inset-y-0 left-0 right-0 rounded-full", styles.line].join(" ")} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
