// src/components/pipeline/FlowProgress.tsx
"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import type { ReactNode } from "react";
import type { PipelineFlow, PipelineNode, PipelineNodeState } from "@/types/pipeline-flow";

type FlowProgressProps = {
  flow: PipelineFlow;
  className?: string;
  variant?: "default" | "board";
  header?: ReactNode;
};

type RowOptions = {
  compact?: boolean;
  dense?: boolean;
  gapClass?: string;
  connectorColor?: string;
  connectorWidthClass?: string;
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

function branchCardClasses(tone: "main" | "sales" | "purchase" | "result") {
  if (tone === "main") {
    return "border-slate-200 bg-slate-50/80";
  }
  if (tone === "sales") {
    return "border-sky-100 bg-gradient-to-r from-sky-50 to-cyan-50/80";
  }
  if (tone === "purchase") {
    return "border-emerald-100 bg-gradient-to-r from-emerald-50 to-teal-50/70";
  }
  return "border-amber-100 bg-gradient-to-br from-amber-50 via-orange-50/90 to-white";
}

export default function FlowProgress({
  flow,
  className,
  variant = "default",
  header,
}: FlowProgressProps) {
  const router = useRouter();
  const isBoardVariant = variant === "board";
  const desktopViewportRef = useRef<HTMLDivElement | null>(null);
  const desktopContentRef = useRef<HTMLDivElement | null>(null);
  const [desktopScale, setDesktopScale] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const [autoFit, setAutoFit] = useState(true);
  const [desktopReady, setDesktopReady] = useState(false);
  const desktopDense = true;
  const mainNodes = clampNodes(flow.mainNodes, 4);
  const salesNodes = clampNodes(flow.salesBranchNodes, 4);
  const purchaseNodes = clampNodes(flow.purchaseBranchNodes, 4);
  const profitNode = flow.profitNode;

  useLayoutEffect(() => {
    setDesktopReady(false);
    if (isBoardVariant) {
      setDesktopScale(1);
      setFitScale(1);
      setAutoFit(true);
      setDesktopReady(true);
      return;
    }

    const viewport = desktopViewportRef.current;
    const content = desktopContentRef.current;
    if (!viewport || !content) return;

    const recalc = () => {
      const viewportWidth = Math.max(1, viewport.clientWidth - 8);
      const contentWidth = Math.max(1, content.scrollWidth);
      const nextFitScale = Math.min(1, Math.max(0.72, viewportWidth / contentWidth));
      const roundedFitScale = Number(nextFitScale.toFixed(3));
      setFitScale(roundedFitScale);
      setDesktopScale((current) => (autoFit ? roundedFitScale : current));
      setDesktopReady(true);
    };

    recalc();
    const ro = new ResizeObserver(() => recalc());
    ro.observe(viewport);
    ro.observe(content);
    return () => ro.disconnect();
  }, [flow, isBoardVariant, autoFit]);

  const zoomOut = () => {
    setAutoFit(false);
    setDesktopScale((current) => Math.max(0.72, Number((current - 0.06).toFixed(3))));
  };

  const zoomIn = () => {
    setAutoFit(false);
    setDesktopScale((current) => Math.min(1.2, Number((current + 0.06).toFixed(3))));
  };

  const resetFit = () => {
    setAutoFit(true);
    setDesktopScale(fitScale);
  };

  const setMaxScale = () => {
    setAutoFit(false);
    setDesktopScale(1.2);
  };

  const handleNodeClick = (node: PipelineNode) => {
    if (node.key === "profit" && !node.isInActualPath) {
      toast("利润节点待形成完整链路");
      return;
    }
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
      dense?: boolean;
    }
  ) => {
    const compact = opts?.compact ?? false;
    const dense = opts?.dense ?? false;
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
              ? dense
                ? "h-9 w-9 shadow-[0_0_0_7px_rgba(251,191,36,0.14)]"
                : compact
                  ? "h-11 w-11 shadow-[0_0_0_9px_rgba(251,191,36,0.14)]"
                  : "h-12 w-12 shadow-[0_0_0_10px_rgba(251,191,36,0.14)]"
              : dense
                ? "h-7 w-7 shadow-[0_8px_18px_rgba(148,163,184,0.08)]"
                : compact
                  ? "h-8.5 w-8.5 shadow-[0_10px_24px_rgba(148,163,184,0.08)]"
                  : "h-10 w-10 shadow-[0_12px_28px_rgba(148,163,184,0.10)]",
            node.isClickable ? "group-hover:scale-[1.04]" : "",
            styles.dot,
          ].join(" ")}
        >
          {node.state === "completed" ? (
            "✓"
          ) : (
            <span className="h-2.5 w-2.5 rounded-full bg-current" />
          )}
        </div>
        <div
          className={[
            dense ? "mt-1 text-[12px]" : compact ? "mt-1.5 text-[14px]" : "mt-2.5 text-[15px]",
            "font-semibold",
            styles.text,
          ].join(" ")}
        >
          {node.label}
        </div>
        <div
          className={[
            dense ? "mt-0.5 px-2 py-0.5" : compact ? "mt-1 px-2.5 py-1" : "mt-1.5 px-2.5 py-1",
            "rounded-full text-[10px] font-medium",
            styles.tag,
          ].join(" ")}
        >
          {STATE_TEXT[node.state]}
        </div>
        {node.metaText ? (
          <div
            className={[
              dense ? "mt-0.5 text-[9px]" : compact ? "mt-1 text-[10px]" : "mt-1.5 text-[11px]",
              "font-medium leading-none text-slate-500",
            ].join(" ")}
          >
            {node.metaText}
          </div>
        ) : null}
      </button>
    );
  };

  const renderRow = (nodes: PipelineNode[], opts?: RowOptions) => {
    const compact = opts?.compact ?? false;
    const dense = opts?.dense ?? false;
    const gapClass = opts?.gapClass || "gap-4";
    const connectorColor = opts?.connectorColor || "#cbd5e1";
    const connectorWidthClass = opts?.connectorWidthClass || "w-10";

    return (
      <div className={`flex flex-wrap items-start ${gapClass}`}>
        {nodes.map((node, index) => (
          <div key={node.key} className="flex items-center">
            {renderNode(node, { compact, dense })}
            {index < nodes.length - 1 ? (
              <div
                className={`${dense ? "mx-1.5 mt-3" : "mx-2 mt-4"} h-[2px] ${connectorWidthClass} rounded-full`}
                style={{ backgroundColor: connectorColor }}
              />
            ) : null}
          </div>
        ))}
      </div>
    );
  };

  const renderBranchCard = (params: {
    title: string;
    tone: "main" | "sales" | "purchase";
    titleClassName: string;
    nodes: PipelineNode[];
    connectorColor: string;
    compact?: boolean;
    dense?: boolean;
    gapClass?: string;
    connectorWidthClass?: string;
  }) => (
    <div
      className={[
        params.dense ? "rounded-[20px] px-4 py-3" : "rounded-[26px] px-5 py-4",
        "border",
        branchCardClasses(params.tone),
      ].join(" ")}
    >
      <div
        className={[
          params.dense ? "mb-2 text-xs" : "mb-3 text-sm",
          "font-semibold",
          params.titleClassName,
        ].join(" ")}
      >
        {params.title}
      </div>
      {renderRow(params.nodes, {
        compact: params.compact,
        dense: params.dense,
        gapClass: params.gapClass,
        connectorColor: params.connectorColor,
        connectorWidthClass: params.connectorWidthClass,
      })}
    </div>
  );

  const renderMainBranchCard = (params: {
    compact?: boolean;
    dense?: boolean;
    gapClass?: string;
    connectorWidthClass?: string;
    titleClassName: string;
  }) => (
    <div>
      {flow.contractCloseStatusLabel ? (
        <div
          className={[
            params.dense ? "mb-1.5 px-4 text-xs" : "mb-2 px-5 text-sm",
            "font-semibold",
            params.titleClassName,
          ].join(" ")}
        >
          合同：{flow.contractCloseStatusLabel}
        </div>
      ) : null}
      {renderBranchCard({
        title: "主链",
        tone: "main",
        titleClassName: params.titleClassName,
        nodes: mainNodes,
        compact: params.compact,
        dense: params.dense,
        gapClass: params.gapClass,
        connectorColor: "#cbd5e1",
        connectorWidthClass: params.connectorWidthClass,
      })}
    </div>
  );

  return (
    <section
      className={[
        "overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-[0_16px_50px_rgba(15,23,42,0.06)]",
        className || "",
      ].join(" ")}
    >
      <div
        className={[
          "bg-[radial-gradient(circle_at_top_left,rgba(186,230,253,0.22),transparent_28%),radial-gradient(circle_at_bottom_right,rgba(253,230,138,0.18),transparent_24%)]",
          isBoardVariant ? "px-3 py-4 md:px-4 md:py-4" : "px-4 py-4 md:px-5 md:py-4",
        ].join(" ")}
      >
        {header ? <div className="mb-4">{header}</div> : null}
        <div className="space-y-6 lg:hidden">
          {renderMainBranchCard({
            titleClassName: "text-slate-700",
          })}
          <div className="grid gap-5 md:grid-cols-2">
            {renderBranchCard({
              title: "销售链",
              tone: "sales",
              titleClassName: "text-sky-700",
              nodes: salesNodes,
              connectorColor: "#7dd3fc",
            })}
            {renderBranchCard({
              title: "采购链",
              tone: "purchase",
              titleClassName: "text-emerald-700",
              nodes: purchaseNodes,
              connectorColor: "#86efac",
            })}
          </div>
          {profitNode ? (
            <div className={`rounded-[26px] border px-5 py-4 ${branchCardClasses("result")}`}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="text-sm font-semibold text-amber-700">利润结果</div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {renderNode(profitNode)}
                {flow.paymentStatusLabel ? (
                  <div className="rounded-2xl bg-white/80 px-4 py-3 text-sm text-slate-600">
                    当前结算状态：
                    <span className="font-semibold text-slate-900">{flow.paymentStatusLabel}</span>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="relative hidden lg:block">
          <div className="mb-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={zoomOut}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              -
            </button>
            <button
              type="button"
              onClick={resetFit}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              适配
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoFit(false);
                setDesktopScale(1);
              }}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              100%
            </button>
            <button
              type="button"
              onClick={setMaxScale}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              最大
            </button>
            <button
              type="button"
              onClick={zoomIn}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              +
            </button>
            <span className="min-w-[46px] text-right text-xs font-semibold text-slate-500">
              {Math.round(desktopScale * 100)}%
            </span>
          </div>
          <div
            ref={desktopViewportRef}
            className="overflow-hidden"
            style={{ opacity: desktopReady ? 1 : 0, transition: "opacity .12s ease" }}
          >
            <div
              ref={desktopContentRef}
              className="min-w-max p-1"
              style={!isBoardVariant ? { zoom: desktopScale } : undefined}
            >
              <div
                className={`mx-auto flex items-center justify-center ${isBoardVariant ? "gap-3" : "gap-2.5"}`}
              >
                <div className="shrink-0">
                  {renderMainBranchCard({
                    titleClassName: "text-slate-700 tracking-[0.12em]",
                    compact: true,
                    dense: desktopDense,
                    gapClass: "gap-1",
                    connectorWidthClass: "w-4",
                  })}
                </div>

                <div
                  className={`relative flex shrink-0 items-center justify-center ${
                    isBoardVariant ? "h-[130px] w-[34px]" : "h-[122px] w-[32px]"
                  }`}
                >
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

                <div className={`shrink-0 ${isBoardVariant ? "space-y-2.5" : "space-y-2"}`}>
                  {renderBranchCard({
                    title: "销售链",
                    tone: "sales",
                    titleClassName: "text-sky-700 tracking-[0.16em]",
                    nodes: salesNodes,
                    compact: true,
                    dense: desktopDense,
                    gapClass: "gap-1",
                    connectorColor: "#7dd3fc",
                    connectorWidthClass: "w-4",
                  })}
                  {renderBranchCard({
                    title: "采购链",
                    tone: "purchase",
                    titleClassName: "text-emerald-700 tracking-[0.16em]",
                    nodes: purchaseNodes,
                    compact: true,
                    dense: desktopDense,
                    gapClass: "gap-1",
                    connectorColor: "#86efac",
                    connectorWidthClass: "w-4",
                  })}
                </div>

                <div
                  className={`relative flex shrink-0 items-center justify-center ${
                    isBoardVariant ? "h-[130px] w-[42px]" : "h-[122px] w-[40px]"
                  }`}
                >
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
                    <path
                      d="M4 46 C26 46, 30 82, 50 82"
                      stroke="#f5d88b"
                      strokeWidth="2"
                      fill="none"
                    />
                    <path
                      d="M4 118 C26 118, 30 82, 50 82"
                      stroke="#f5d88b"
                      strokeWidth="2"
                      fill="none"
                    />
                    <path
                      d="M50 82 L62 82"
                      stroke="#f5d88b"
                      strokeWidth="2"
                      fill="none"
                      markerEnd="url(#merge-arrow)"
                    />
                  </svg>
                </div>

                {profitNode ? (
                  <div
                    className={[
                      "shrink-0 border",
                      isBoardVariant ? "rounded-[22px] px-4 py-4" : "rounded-[20px] px-4 py-4",
                      branchCardClasses("result"),
                    ].join(" ")}
                  >
                    <div className="mb-3 text-center text-[11px] font-semibold tracking-[0.18em] text-amber-700">
                      利润结果
                    </div>
                    <div
                      className={`flex flex-col items-center ${isBoardVariant ? "gap-2" : "gap-2"}`}
                    >
                      {renderNode(profitNode, { compact: true, dense: desktopDense })}
                      {flow.paymentStatusLabel ? (
                        <div className="rounded-2xl bg-white/85 px-4 py-3 text-center text-xs leading-5 text-slate-600">
                          结算状态
                          <div className="font-semibold text-slate-900">
                            {flow.paymentStatusLabel}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
