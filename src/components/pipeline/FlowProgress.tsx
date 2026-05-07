// src/components/pipeline/FlowProgress.tsx
"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Box,
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  ClipboardList,
  CircleDollarSign,
  Expand,
  FileText,
  Layers3,
  Minus,
  PackageCheck,
  Plus,
  ReceiptText,
  ShoppingBag,
  ShoppingCart,
  Truck,
  WalletCards,
} from "lucide-react";
import { toast } from "react-hot-toast";
import type { ReactNode } from "react";
import type {
  PipelineFlow,
  PipelineNextAction,
  PipelineNode,
  PipelineNodeState,
} from "@/types/pipeline-flow";

type FlowProgressProps = {
  flow: PipelineFlow;
  className?: string;
  variant?: "default" | "board";
  header?: ReactNode;
  nodeHrefResolver?: (node: PipelineNode) => string | null;
};

type RowOptions = {
  compact?: boolean;
  dense?: boolean;
  shape?: "square" | "circle";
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

const MOBILE_STATE_TEXT: Record<PipelineNodeState, string> = {
  completed: "已完成",
  current: "当前",
  upcoming: "未开始",
  skipped: "已跳过",
  optional: "未开始",
  warning: "异常",
};

const NODE_ICON: Record<PipelineNode["key"], ReactNode> = {
  contract: <FileText className="h-6 w-6" strokeWidth={1.8} />,
  hold: <Box className="h-6 w-6" strokeWidth={1.8} />,
  inventory: <Layers3 className="h-6 w-6" strokeWidth={1.8} />,
  loading: <Truck className="h-7 w-7" strokeWidth={1.8} />,
  delivery: <PackageCheck className="h-6 w-6" strokeWidth={1.8} />,
  settlement: <ReceiptText className="h-6 w-6" strokeWidth={1.8} />,
  payment: <CircleDollarSign className="h-6 w-6" strokeWidth={1.8} />,
  salesInvoice: <FileText className="h-4 w-4" strokeWidth={1.8} />,
  purchase: <ClipboardList className="h-6 w-6" strokeWidth={1.8} />,
  payable: <WalletCards className="h-5 w-5" strokeWidth={1.8} />,
  purchasePayment: <CircleDollarSign className="h-5 w-5" strokeWidth={1.8} />,
  invoice: <FileText className="h-5 w-5" strokeWidth={1.8} />,
  profit: <CircleDollarSign className="h-7 w-7" strokeWidth={1.8} />,
};

const NEXT_ACTION_LABEL: Record<PipelineNextAction["key"], string> = {
  hold: "去留货",
  inventory: "去库存",
  purchase: "去进货单",
  loading: "去装车",
  delivery: "去发货",
};

function clampNodes(nodes: PipelineNode[], size: number) {
  return nodes.slice(0, size);
}

function branchCardClasses(tone: "main" | "sales" | "purchase" | "result") {
  if (tone === "main") {
    return "border-transparent bg-transparent";
  }
  if (tone === "sales") {
    return "border-blue-200 bg-blue-50/35";
  }
  if (tone === "purchase") {
    return "border-emerald-200 bg-emerald-50/35";
  }
  return "border-amber-200 bg-amber-50/50";
}

export default function FlowProgress({
  flow,
  className,
  variant = "default",
  header,
  nodeHrefResolver,
}: FlowProgressProps) {
  const router = useRouter();
  const isBoardVariant = variant === "board";
  const desktopViewportRef = useRef<HTMLDivElement | null>(null);
  const desktopContentRef = useRef<HTMLDivElement | null>(null);
  const [desktopScale, setDesktopScale] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const [autoFit, setAutoFit] = useState(true);
  const [desktopReady, setDesktopReady] = useState(false);
  const [nextActionsOpen, setNextActionsOpen] = useState(false);
  const desktopDense = true;
  const mainNodes = clampNodes(flow.mainNodes, 4);
  const salesNodes = clampNodes(flow.salesBranchNodes, 4);
  const purchaseNodes = clampNodes(flow.purchaseBranchNodes, 4);
  const profitNode = flow.profitNode;

  useLayoutEffect(() => {
    setDesktopReady(false);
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
  }, [flow, autoFit]);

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
    const resolvedHref = nodeHrefResolver ? nodeHrefResolver(node) : node.href;
    if (resolvedHref) {
      router.push(resolvedHref);
      return;
    }
    toast(node.hint || "该环节尚未生成");
  };

  const handleNextActionClick = (action: PipelineNextAction) => {
    setNextActionsOpen(false);
    router.push(action.href);
  };

  const renderNextActions = () => {
    if (isBoardVariant || flow.nextActions.length === 0) return null;

    return (
      <div className="mb-4 flex justify-end">
        <div className="relative w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setNextActionsOpen((prev) => !prev)}
            className="inline-flex h-10 w-full items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 sm:w-auto"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            <span>下一步</span>
            <ChevronDown className="ml-1.5 h-4 w-4" />
          </button>
          {nextActionsOpen ? (
            <div className="mt-2 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-lg sm:absolute sm:right-0 sm:z-30 sm:w-40">
              {flow.nextActions.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  onClick={() => handleNextActionClick(action)}
                  className="flex w-full rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100"
                >
                  {NEXT_ACTION_LABEL[action.key] || action.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  const renderNode = (
    node: PipelineNode,
    opts?: {
      compact?: boolean;
      dense?: boolean;
      shape?: "square" | "circle" | "result";
    }
  ) => {
    const compact = opts?.compact ?? false;
    const dense = opts?.dense ?? false;
    const shape = opts?.shape || "circle";
    const styles = NODE_STYLES[node.state];
    const isCurrent = node.key === flow.currentStageKey;
    const isCompleted = node.state === "completed";
    const icon = NODE_ICON[node.key];

    if (isCurrent) {
      return (
        <button
          key={node.key}
          type="button"
          onClick={() => handleNodeClick(node)}
          className={[
            "group relative flex flex-col items-center rounded-[18px] border border-amber-300 bg-amber-50/95 px-4 py-3 text-center outline-none shadow-[0_0_0_8px_rgba(251,191,36,0.10)] transition-all duration-200",
            node.isClickable ? "cursor-pointer hover:-translate-y-0.5" : "cursor-not-allowed",
            dense ? "min-w-[74px]" : "min-w-[86px]",
          ].join(" ")}
        >
          <span className="absolute -top-5 rounded-md border border-amber-300 bg-white px-2 py-0.5 text-xs font-bold text-amber-700 shadow-sm">
            当前
          </span>
          <span
            className={[
              "flex items-center justify-center rounded-full border border-amber-300 bg-amber-100 text-amber-700",
              dense ? "h-11 w-11" : compact ? "h-12 w-12" : "h-14 w-14",
            ].join(" ")}
          >
            {icon}
          </span>
          <span className="mt-2 whitespace-nowrap text-sm font-black text-amber-700">
            {node.label}
          </span>
          <span className="mt-1 rounded-md border border-amber-200 bg-white px-2 py-0.5 text-xs font-bold text-amber-700">
            当前
          </span>
          {node.metaText ? (
            <span className="mt-1 whitespace-nowrap text-[11px] font-semibold text-slate-500">
              {node.metaText}
            </span>
          ) : null}
        </button>
      );
    }

    if (shape === "result") {
      return (
        <button
          key={node.key}
          type="button"
          onClick={() => handleNodeClick(node)}
          className={[
            "group flex flex-col items-center text-center outline-none transition-all duration-200",
            node.isClickable ? "cursor-pointer hover:-translate-y-0.5" : "cursor-not-allowed",
          ].join(" ")}
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-amber-300 bg-white text-slate-700 shadow-sm">
            {icon}
          </span>
          <span className="mt-4 text-lg font-black text-slate-700">{node.label}</span>
          <span className="mt-2 rounded-lg bg-slate-100 px-3 py-1 text-sm font-bold text-slate-600">
            {STATE_TEXT[node.state]}
          </span>
        </button>
      );
    }

    return (
      <button
        key={node.key}
        type="button"
        onClick={() => handleNodeClick(node)}
        className={[
          "group relative flex flex-col items-center text-center outline-none transition-all duration-200",
          node.isClickable ? "cursor-pointer" : "cursor-not-allowed",
          "hover:-translate-y-0.5",
        ].join(" ")}
      >
        {isCompleted ? (
          <span className="absolute -top-2 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-base font-black text-white shadow-sm">
            ✓
          </span>
        ) : (
          <span className="absolute -top-1 z-20 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-slate-500 shadow-sm" />
        )}
        <div
          className={[
            "flex items-center justify-center border bg-white text-slate-700 shadow-[0_8px_22px_rgba(148,163,184,0.12)] transition-all",
            shape === "square" ? "rounded-xl" : "rounded-full",
            dense
              ? shape === "square"
                ? "h-[54px] w-[54px]"
                : "h-[58px] w-[58px]"
              : compact
                ? shape === "square"
                  ? "h-[58px] w-[58px]"
                  : "h-[62px] w-[62px]"
                : shape === "square"
                  ? "h-[66px] w-[66px]"
                  : "h-[68px] w-[68px]",
            node.isClickable ? "group-hover:scale-[1.04]" : "",
            isCompleted ? "border-slate-200" : styles.dot,
          ].join(" ")}
        >
          {icon}
        </div>
        <div
          className={[
            dense ? "mt-2 text-[13px]" : compact ? "mt-2 text-sm" : "mt-2.5 text-base",
            "whitespace-nowrap font-black",
            styles.text,
          ].join(" ")}
        >
          {node.label}
        </div>
        <div
          className={[
            dense ? "mt-1 px-2 py-0.5" : compact ? "mt-1 px-2.5 py-1" : "mt-1.5 px-3 py-1",
            "rounded-md border text-xs font-bold",
            isCompleted ? "border-emerald-200" : "border-slate-200",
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
    const shape = opts?.shape || "circle";
    const gapClass = opts?.gapClass || "gap-4";
    const connectorColor = opts?.connectorColor || "#cbd5e1";
    const connectorWidthClass = opts?.connectorWidthClass || "w-10";

    return (
      <div className={`flex flex-wrap items-start ${gapClass}`}>
        {nodes.map((node, index) => (
          <div key={node.key} className="flex items-center">
            {renderNode(node, { compact, dense, shape })}
            {index < nodes.length - 1 ? (
              <div
                className={`${dense ? "mx-2 mt-6" : "mx-2 mt-8"} h-[2px] ${connectorWidthClass} rounded-full`}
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
        params.dense ? "rounded-[14px] px-5 py-4" : "rounded-[18px] px-6 py-5",
        "border",
        branchCardClasses(params.tone),
      ].join(" ")}
    >
      <div
        className={[
          params.dense ? "mb-4 text-base" : "mb-5 text-lg",
          "flex items-center gap-2 font-black",
          params.titleClassName,
        ].join(" ")}
      >
        {params.tone === "sales" ? <ShoppingCart className="h-5 w-5" strokeWidth={2} /> : null}
        {params.tone === "purchase" ? <ShoppingCart className="h-5 w-5" strokeWidth={2} /> : null}
        {params.title}
      </div>
      {renderRow(params.nodes, {
        compact: params.compact,
        dense: params.dense,
        gapClass: params.gapClass,
        connectorColor: params.connectorColor,
        connectorWidthClass: params.connectorWidthClass,
        shape: params.tone === "main" ? "square" : "circle",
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

  const mobileConnectorClass = (node: PipelineNode) =>
    node.state === "completed" || node.state === "current" ? "bg-emerald-500" : "bg-slate-200";

  const renderMobileFlowRow = (nodes: PipelineNode[], compact = false) => (
    <div className="grid grid-cols-4 items-start gap-0">
      {nodes.map((node, index) => {
        const styles = NODE_STYLES[node.state];
        return (
          <div key={node.key} className="relative flex min-w-0 flex-col items-center text-center">
            {index < nodes.length - 1 ? (
              <div
                className={[
                  "absolute left-1/2 top-[16px] h-px w-full translate-x-[16px]",
                  mobileConnectorClass(node),
                ].join(" ")}
              />
            ) : null}
            <button
              type="button"
              onClick={() => handleNodeClick(node)}
              className={[
                "relative z-10 flex flex-col items-center text-center outline-none",
                node.isClickable ? "cursor-pointer active:scale-95" : "cursor-not-allowed",
              ].join(" ")}
            >
              <span
                className={[
                  "flex items-center justify-center rounded-full border-2 text-sm font-bold",
                  compact ? "h-8 w-8" : "h-10 w-10",
                  styles.dot,
                ].join(" ")}
              >
                {node.state === "completed" ? (
                  "✓"
                ) : (
                  <span className="h-2.5 w-2.5 rounded-full bg-current" />
                )}
              </span>
              <span
                className={[
                  "mt-2.5 text-[13px] font-bold leading-tight",
                  node.state === "current" ? "text-amber-700" : styles.text,
                ].join(" ")}
              >
                {node.label}
              </span>
              <span
                className={[
                  "mt-1 text-[12px] font-medium leading-tight",
                  node.state === "completed" ? "text-emerald-700" : "text-slate-500",
                ].join(" ")}
              >
                {MOBILE_STATE_TEXT[node.state]}
              </span>
              {node.metaText ? (
                <span className="mt-1 text-[10px] font-medium leading-tight text-slate-500">
                  {node.metaText}
                </span>
              ) : null}
            </button>
          </div>
        );
      })}
    </div>
  );

  return (
    <section
      className={[
        "md:overflow-hidden md:rounded-[14px] md:border md:border-slate-200 md:bg-white md:shadow-[0_6px_18px_rgba(15,23,42,0.06)]",
        className || "",
      ].join(" ")}
    >
      <div
        className={[
          "bg-transparent p-0 md:bg-white",
          isBoardVariant ? "md:px-4 md:py-4" : "md:px-7 md:py-6",
        ].join(" ")}
      >
        {header ? <div className="mb-4">{header}</div> : null}
        {renderNextActions()}
        <div className="space-y-3.5 md:hidden">
          <div className="rounded-[14px] border border-slate-200 bg-white px-4 py-4 shadow-sm">
            <div className="mb-5 text-[17px] font-bold text-slate-950">主链</div>
            {renderMobileFlowRow(mainNodes)}
          </div>

          <div className="overflow-hidden rounded-[14px] border border-sky-100 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-sky-100 bg-sky-50/70 px-4 py-2.5">
              <div className="flex items-center gap-2 text-[17px] font-bold text-blue-700">
                <ShoppingBag className="h-5 w-5" strokeWidth={1.9} />
                <span>销售链</span>
              </div>
              <span className="text-xl leading-none text-slate-700">⌄</span>
            </div>
            <div className="px-4 py-4">{renderMobileFlowRow(salesNodes, true)}</div>
            <div className="mx-4 border-t border-slate-100 py-2.5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[12px]">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 whitespace-nowrap text-slate-500">合同编号</span>
                  <span className="min-w-0 truncate font-bold text-slate-950">
                    {flow.mobileSummary?.contractNo || "—"}
                  </span>
                </div>
                <div className="flex shrink-0 items-center justify-end gap-2">
                  <span className="whitespace-nowrap text-slate-500">合同金额</span>
                  <span className="whitespace-nowrap font-bold text-slate-950">
                    {flow.mobileSummary?.contractAmountText || "—"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-[14px] border border-emerald-100 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/60 px-4 py-2.5">
              <div className="flex items-center gap-2 text-[17px] font-bold text-emerald-700">
                <ShoppingCart className="h-5 w-5" strokeWidth={1.9} />
                <span>采购链</span>
              </div>
              <span className="text-xl leading-none text-slate-700">⌄</span>
            </div>
            <div className="px-4 py-4">{renderMobileFlowRow(purchaseNodes, true)}</div>
            <div className="mx-4 border-t border-slate-100 py-2.5">
              <div className="grid grid-cols-3 divide-x divide-slate-100 text-[13px]">
                <div>
                  <div className="text-slate-500">供应商</div>
                  <div className="mt-1 truncate font-semibold text-slate-950">
                    {flow.mobileSummary?.purchaseSupplierName || "—"}
                  </div>
                </div>
                <div className="px-3 text-center">
                  <div className="text-slate-500">进货量</div>
                  <div className="mt-1 font-semibold text-slate-950">
                    {flow.mobileSummary?.purchaseQuantityText || "—"}
                  </div>
                </div>
                <div className="pl-3 text-right">
                  <div className="text-slate-500">进货金额</div>
                  <div className="mt-1 font-bold text-slate-950">
                    {flow.mobileSummary?.purchaseAmountText || "—"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="hidden space-y-6 md:block lg:hidden">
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
          <div
            className={[
              "flex items-center justify-between gap-6",
              isBoardVariant ? "mb-3" : "mb-5",
            ].join(" ")}
          >
            <div className="flex items-center gap-4">
              <div
                className={[
                  "flex items-center justify-center rounded-xl bg-blue-100 text-blue-600",
                  isBoardVariant ? "h-11 w-11" : "h-[52px] w-[52px]",
                ].join(" ")}
              >
                <FileText className={isBoardVariant ? "h-6 w-6" : "h-8 w-8"} strokeWidth={1.9} />
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={[
                    "font-black text-slate-900",
                    isBoardVariant ? "text-lg" : "text-xl",
                  ].join(" ")}
                >
                  合同：
                </span>
                <span className="rounded-lg bg-blue-50 px-3 py-1 text-sm font-black text-blue-600">
                  {flow.contractCloseStatusLabel || "未完结"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={zoomOut}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={resetFit}
                className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                适配
              </button>
              <button
                type="button"
                onClick={() => {
                  setAutoFit(false);
                  setDesktopScale(1);
                }}
                className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                100%
              </button>
              <button
                type="button"
                onClick={setMaxScale}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              >
                <Expand className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={zoomIn}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div
            ref={desktopViewportRef}
            className={[
              isBoardVariant ? "pb-1" : "pb-6",
              isBoardVariant ? "overflow-visible" : "overflow-hidden",
            ].join(" ")}
            style={{ opacity: desktopReady ? 1 : 0, transition: "opacity .12s ease" }}
          >
            <div
              ref={desktopContentRef}
              className={["min-w-max px-1", isBoardVariant ? "py-3" : "py-6"].join(" ")}
              style={{ zoom: desktopScale }}
            >
              <div
                className={`mx-auto flex items-center justify-center ${isBoardVariant ? "gap-5" : "gap-6"}`}
              >
                <div className="flex shrink-0 items-center gap-5">
                  <div className="flex items-center gap-3 text-lg font-black text-slate-800">
                    <span className="h-5 w-1 rounded-full bg-blue-500" />
                    主链
                  </div>
                  {renderRow(mainNodes, {
                    compact: true,
                    dense: desktopDense,
                    shape: "square",
                    gapClass: "gap-0",
                    connectorColor: "#cbd5e1",
                    connectorWidthClass: "w-11",
                  })}
                </div>

                <div
                  className={`relative flex shrink-0 items-center justify-center ${
                    isBoardVariant ? "h-[210px] w-[62px]" : "h-[210px] w-[62px]"
                  }`}
                >
                  <svg
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    viewBox="0 0 78 236"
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
                      d="M2 118 C24 118, 26 58, 76 58"
                      stroke="#3b82f6"
                      strokeWidth="2"
                      fill="none"
                    />
                    <path
                      d="M2 118 C24 118, 26 178, 76 178"
                      stroke="#10b981"
                      strokeWidth="2"
                      fill="none"
                    />
                  </svg>
                </div>

                <div className={`shrink-0 ${isBoardVariant ? "space-y-5" : "space-y-5"}`}>
                  {renderBranchCard({
                    title: "销售链",
                    tone: "sales",
                    titleClassName: "text-blue-700",
                    nodes: salesNodes,
                    compact: true,
                    dense: desktopDense,
                    gapClass: "gap-0",
                    connectorColor: "#94a3b8",
                    connectorWidthClass: "w-10",
                  })}
                  {renderBranchCard({
                    title: "采购链",
                    tone: "purchase",
                    titleClassName: "text-emerald-700",
                    nodes: purchaseNodes,
                    compact: true,
                    dense: desktopDense,
                    gapClass: "gap-0",
                    connectorColor: "#94a3b8",
                    connectorWidthClass: "w-10",
                  })}
                </div>

                <div
                  className={`relative flex shrink-0 items-center justify-center ${
                    isBoardVariant ? "h-[210px] w-[72px]" : "h-[210px] w-[72px]"
                  }`}
                >
                  <svg
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    viewBox="0 0 88 236"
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
                      d="M2 58 C32 58, 36 118, 66 118"
                      stroke="#3b82f6"
                      strokeWidth="2"
                      fill="none"
                    />
                    <path
                      d="M2 178 C32 178, 36 118, 66 118"
                      stroke="#10b981"
                      strokeWidth="2"
                      fill="none"
                    />
                    <path
                      d="M66 118 L86 118"
                      stroke="#f2bd45"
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
                      isBoardVariant ? "rounded-[20px] px-8 py-7" : "rounded-[20px] px-8 py-7",
                      branchCardClasses("result"),
                    ].join(" ")}
                  >
                    <div className="mb-6 flex items-center justify-center gap-3 text-xl font-black text-amber-700">
                      <ChartNoAxesColumnIncreasing className="h-6 w-6" strokeWidth={2} />
                      <span>利润结果</span>
                    </div>
                    <div className="flex flex-col items-center">
                      {renderNode(profitNode, {
                        compact: true,
                        dense: desktopDense,
                        shape: "result",
                      })}
                      {flow.paymentStatusLabel ? (
                        <div className="mt-6 w-full border-t border-dashed border-amber-200 pt-5 text-center">
                          <div className="text-base font-bold text-slate-600">结算状态</div>
                          <div className="mt-2 rounded-xl bg-white px-5 py-2 text-lg font-black text-slate-950 shadow-sm">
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
