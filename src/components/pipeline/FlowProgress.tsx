// src/components/pipeline/FlowProgress.tsx
"use client";

import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import type { PipelineFlow, PipelineNode, PipelineNodeState } from "@/types/pipeline-flow";

type FlowProgressProps = {
  flow: PipelineFlow;
  className?: string;
};

const NODE_STYLES: Record<
  PipelineNodeState,
  { dot: string; text: string; tag: string; line: string }
> = {
  completed: {
    dot: "border-emerald-400 bg-emerald-400 text-white",
    text: "text-emerald-700",
    tag: "bg-emerald-50 text-emerald-700",
    line: "#a7e3c8",
  },
  current: {
    dot: "border-amber-400 bg-amber-300 text-amber-950",
    text: "text-amber-700",
    tag: "bg-amber-50 text-amber-700",
    line: "#f7cf78",
  },
  upcoming: {
    dot: "border-slate-300 bg-white text-slate-500",
    text: "text-slate-500",
    tag: "bg-slate-100 text-slate-500",
    line: "#cbd5e1",
  },
  skipped: {
    dot: "border-slate-300 bg-slate-100 text-slate-400",
    text: "text-slate-400",
    tag: "bg-slate-100 text-slate-400",
    line: "#cbd5e1",
  },
  optional: {
    dot: "border-slate-200 bg-white text-slate-300",
    text: "text-slate-400",
    tag: "bg-slate-50 text-slate-400",
    line: "#cbd5e1",
  },
  warning: {
    dot: "border-rose-400 bg-rose-400 text-white",
    text: "text-rose-700",
    tag: "bg-rose-50 text-rose-700",
    line: "#fb7185",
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

function clampNodes(nodes: PipelineNode[], size: number) {
  return nodes.slice(0, size);
}

export default function FlowProgress({ flow, className }: FlowProgressProps) {
  const router = useRouter();
  const mainNodes = clampNodes(flow.mainNodes, 4);
  const salesNodes = clampNodes(flow.salesBranchNodes, 4);
  const purchaseNodes = clampNodes(flow.purchaseBranchNodes, 4);
  const profitNode = flow.profitNode;

  const handleNodeClick = (node: PipelineNode) => {
    if (node.href) {
      router.push(node.href);
      return;
    }
    toast(node.hint || "该环节尚未生成");
  };

  const renderNode = (
    node: PipelineNode,
    opts?: {
      compact?: boolean;
    }
  ) => {
    const compact = opts?.compact ?? false;
    const styles = NODE_STYLES[node.state];
    const isCurrent = node.key === flow.currentStageKey;

    return (
      <button
        key={node.key}
        type="button"
        onClick={() => handleNodeClick(node)}
        className={[
          "group flex flex-col items-center text-center outline-none transition-all duration-200",
          node.isClickable ? "cursor-pointer" : "cursor-not-allowed",
          isCurrent ? "scale-[1.02]" : "hover:-translate-y-0.5",
        ].join(" ")}
      >
        <div
          className={[
            "flex items-center justify-center rounded-full border-2 text-xs font-bold transition-all",
            isCurrent
              ? compact
                ? "h-11 w-11 shadow-[0_0_0_9px_rgba(251,191,36,0.14)]"
                : "h-12 w-12 shadow-[0_0_0_10px_rgba(251,191,36,0.14)]"
              : compact
                ? "h-8.5 w-8.5 shadow-[0_10px_24px_rgba(148,163,184,0.08)]"
                : "h-10 w-10 shadow-[0_12px_28px_rgba(148,163,184,0.10)]",
            node.isClickable ? "group-hover:scale-[1.04]" : "",
            styles.dot,
          ].join(" ")}
        >
          {node.state === "completed" ? "✓" : <span className="h-2.5 w-2.5 rounded-full bg-current" />}
        </div>
        <div
          className={[
            compact ? "mt-1.5 text-[14px]" : "mt-2.5 text-[15px]",
            "font-semibold",
            styles.text,
          ].join(" ")}
        >
          {node.label}
        </div>
        <div
          className={[
            compact ? "mt-1" : "mt-1.5",
            "rounded-full px-2.5 py-1 text-[10px] font-medium",
            styles.tag,
          ].join(" ")}
        >
          {STATE_TEXT[node.state]}
        </div>
      </button>
    );
  };

  const renderRow = (
    nodes: PipelineNode[],
    opts?: {
      compact?: boolean;
      gapClass?: string;
      connectorColor?: string;
        }
      ) => {
    const compact = opts?.compact ?? false;
    const gapClass = opts?.gapClass || "gap-4";
    const connectorColor = opts?.connectorColor || "#cbd5e1";

    return (
      <div className={`flex items-start ${gapClass}`}>
        {nodes.map((node, index) => (
          <div key={node.key} className="flex items-center">
            {renderNode(node, { compact })}
            {index < nodes.length - 1 ? (
              <div
                className="mx-3 mt-4 h-[2px] w-10 rounded-full"
                style={{ backgroundColor: connectorColor }}
              />
            ) : null}
          </div>
        ))}
      </div>
    );
  };

  return (
    <section
      className={[
        "overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-sm",
        className || "",
      ].join(" ")}
    >
      <div className="px-5 py-5 md:px-8 md:py-6">
        <div className="space-y-6 lg:hidden">
          <div>
            <div className="mb-3 text-sm font-semibold text-slate-700">主链</div>
            {renderRow(mainNodes)}
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <div className="mb-3 text-sm font-semibold text-sky-700">销售链</div>
              {renderRow(salesNodes, { connectorColor: "#bae6fd" })}
            </div>
            <div>
              <div className="mb-3 text-sm font-semibold text-emerald-700">采购链</div>
              {renderRow(purchaseNodes, { connectorColor: "#a7f3d0" })}
            </div>
          </div>
          {profitNode ? (
            <div>
              <div className="mb-3 text-sm font-semibold text-amber-700">合流结果</div>
              {renderNode(profitNode)}
            </div>
          ) : null}
        </div>

        <div className="hidden lg:block">
          <div className="p-2">
            <div className="mx-auto flex max-w-[1180px] items-center justify-center gap-7">
              <div className="shrink-0">
                {renderRow(mainNodes, {
                  compact: true,
                  gapClass: "gap-2",
                  connectorColor: "#dbeafe",
                })}
              </div>

              <div className="relative flex h-[164px] w-[54px] shrink-0 items-center justify-center">
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 54 164"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="split-arrow"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M0,0 L8,4 L0,8" fill="#cbd5e1" />
                    </marker>
                  </defs>
                  <path
                    d="M4 82 C18 82, 22 60, 50 46"
                    stroke="#bfdbfe"
                    strokeWidth="2"
                    fill="none"
                    markerEnd="url(#split-arrow)"
                  />
                  <path
                    d="M4 82 C18 82, 22 104, 50 118"
                    stroke="#a7f3d0"
                    strokeWidth="2"
                    fill="none"
                    markerEnd="url(#split-arrow)"
                  />
                </svg>
              </div>

              <div className="shrink-0 space-y-4">
                <div className="px-1 py-1">
                  <div className="mb-3 inline-flex px-1 py-1 text-[11px] font-semibold tracking-[0.16em] text-sky-700">
                    销售链
                  </div>
                  {renderRow(salesNodes, {
                    compact: true,
                    gapClass: "gap-2",
                    connectorColor: "#bae6fd",
                  })}
                </div>

                <div className="px-1 py-1">
                  <div className="mb-3 inline-flex px-1 py-1 text-[11px] font-semibold tracking-[0.16em] text-emerald-700">
                    采购链
                  </div>
                  {renderRow(purchaseNodes, {
                    compact: true,
                    gapClass: "gap-2",
                    connectorColor: "#a7f3d0",
                  })}
                </div>
              </div>

              <div className="relative flex h-[164px] w-[64px] shrink-0 items-center justify-center">
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox="0 0 64 164"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="merge-arrow"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="4"
                      orient="auto"
                    >
                      <path d="M0,0 L8,4 L0,8" fill="#f5d88b" />
                    </marker>
                  </defs>
                  <path d="M4 46 C26 46, 30 82, 50 82" stroke="#f5d88b" strokeWidth="2" fill="none" />
                  <path d="M4 118 C26 118, 30 82, 50 82" stroke="#f5d88b" strokeWidth="2" fill="none" />
                  <path
                    d="M50 82 L62 82"
                    stroke="#f5d88b"
                    strokeWidth="2"
                    fill="none"
                    markerEnd="url(#merge-arrow)"
                  />
                </svg>
                <div className="absolute -top-1 px-2 py-1 text-[11px] font-semibold tracking-[0.14em] text-amber-700">
                  合流
                </div>
              </div>

              {profitNode ? (
                <div className="shrink-0 px-1 py-1">
                  <div className="mb-3 text-center text-[11px] font-semibold tracking-[0.18em] text-amber-700">
                    利润结果
                  </div>
                  {renderNode(profitNode, { compact: true })}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
