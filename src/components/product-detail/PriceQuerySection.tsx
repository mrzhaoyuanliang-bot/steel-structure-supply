// src/components/product-detail/PriceQuerySection.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import WheelPicker from "@/components/common/WheelPicker";
import {
  renderPriceSpecWithThickness,
  shouldShowSeparateThicknessColumn,
} from "@/lib/priceSpecDisplay";

export type UnifiedPriceRow = {
  key?: string | null;
  warehouseName?: string | null;
  spec?: string | null;
  thickness?: string | number | null;
  weightPerMeter?: number | null;
  weightPerPiece?: number | null;
  weight?: number | null;
  weightDisplayText?: string | null;
  material?: string | null;
  pack?: string | null;
  priceTax?: number | null;
  priceNet?: number | null;
  updatedAt?: string | null;
  is_favorite?: number | boolean | null;
};

type FocusKey = null | "spec" | "thk" | "mat";

// ✅ 移动端可滚动下拉组件
function ScrollableDropdown({
  options,
  onSelect,
  placeholder = "选择选项",
}: {
  options: string[];
  onSelect: (value: string) => void;
  placeholder?: string;
}) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 简化的点击处理 - 使用时间戳区分滑动和点击
  const lastInteractionTime = useRef(0);

  const handleOptionClick = (value: string, event: React.MouseEvent | React.TouchEvent) => {
    event.preventDefault();
    event.stopPropagation();

    const now = Date.now();

    // 如果距离上次交互时间太短，认为是滚动误触
    if (now - lastInteractionTime.current < 100) {
      return;
    }

    lastInteractionTime.current = now;
    onSelect(value);
  };

  // 记录滚动时间
  const handleScroll = () => {
    lastInteractionTime.current = Date.now();

    // 清除之前的超时
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }

    // 设置新的超时，200ms后允许点击
    scrollTimeoutRef.current = setTimeout(() => {
      lastInteractionTime.current = 0;
    }, 200);
  };

  return (
    <div className="absolute left-0 right-0 top-[72px] z-[9999] bg-white border border-gray-200 rounded-2xl shadow-lg overflow-hidden">
      <div
        ref={scrollContainerRef}
        className="scrollable-dropdown max-h-[60vh] overflow-y-auto"
        onScroll={handleScroll}
      >
        {options.length > 0 ? (
          options.slice(0, 200).map((o) => (
            <button
              key={String(o)}
              ref={(el) => {
                optionRefs.current[String(o)] = el;
              }}
              type="button"
              tabIndex={-1}
              className="w-full text-left px-4 py-3 text-sm hover:bg-blue-50 active:bg-blue-100 transition border-b last:border-0 border-gray-100"
              onClick={(e) => handleOptionClick(String(o), e)}
              // 移除所有触摸事件，让浏览器原生处理滚动
            >
              {String(o)}
            </button>
          ))
        ) : (
          <div className="px-4 py-3 text-sm text-gray-500 text-center">{placeholder}</div>
        )}
      </div>

      {/* 添加调试信息（仅在开发环境显示） */}
      {process.env.NODE_ENV === "development" && (
        <div className="text-xs text-gray-400 px-2 py-1 border-t">
          选项数: {options.length} | 点击间隔检测
        </div>
      )}
    </div>
  );
}
export type ParseStrategy =
  | "WT"
  | "AB_C"
  | "ABC_T"
  | "MAX_MIN"
  | "STEEL_HASH_RANGE"
  | "MODEL_THICKNESS";

function formatCNY(n: number) {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(n);
}
function toNetFromTax(tax: number) {
  return Math.round(tax / 1.13);
}
function strOrEmpty(v: unknown) {
  return String(v ?? "").trim();
}

function readDisplayValue(v: unknown) {
  const text = String(v ?? "").trim();
  if (!text) return "";

  const normalized = text.toLowerCase();
  if (
    normalized === "-" ||
    normalized === "—" ||
    normalized === "null" ||
    normalized === "undefined"
  ) {
    return "";
  }

  return text;
}

function formatWeightNumber(value: number) {
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function getWeightBadgeText(row: UnifiedPriceRow): string | null {
  const direct = readDisplayValue(row.weightDisplayText);
  if (direct) return direct;

  if (typeof row.weightPerPiece === "number" && row.weightPerPiece > 0) {
    return `${formatWeightNumber(row.weightPerPiece)} kg/支`;
  }

  return null;
}

export default function PriceQuerySection(props: {
  /** 显示控制（父组件已算好 showPriceQuery） */
  show: boolean;

  /** 顶部状态 */
  quoteLoading: boolean;
  total: number;
  rowsCount: number;

  /** 输入框 */
  productType?: string | null;
  parseStrategy: ParseStrategy;
  qSpec: string;
  setQSpec: (v: string) => void;
  qThk: string;
  setQThk: (v: string) => void;
  qMat: string;
  setQMat: (v: string) => void;

  /** 下拉候选 + 移动端建议 */
  isMobile: boolean;
  focusKey: FocusKey;
  setFocusKey: (v: FocusKey) => void;
  closeSuggestSoon: () => void; // 仍保留（父组件可能还在用），但本组件不再依赖它

  specOptions: string[];
  thkOptions: string[];
  matOptions: string[];
  mobileSuggest: { spec: string[]; thk: string[]; mat: string[] };
  showTheoryWeight: boolean;

  /** 查询语句（父组件负责拼接） */
  finalQText: string;

  /** 列表状态 */
  listLoading: boolean;
  listErr: string | null;
  displayRows: UnifiedPriceRow[];

  /** 权限 */
  canSeeNet: boolean;

  /** 动作 */
  onSearch: () => void;
  onClear: () => void;
  onLoadMore: () => void;
  disableLoadMore: boolean;

  onRowClick: (row: UnifiedPriceRow) => void;
  onToggleFav: (row: UnifiedPriceRow) => void;
  clearNonce: number;
}) {
  const {
    show,
    quoteLoading,
    total,
    rowsCount,

    productType,
    parseStrategy,
    qSpec,
    setQSpec,
    qThk,
    setQThk,
    qMat,
    setQMat,

    isMobile,
    focusKey,
    setFocusKey,

    specOptions,
    thkOptions,
    matOptions,
    finalQText,
    showTheoryWeight,

    listLoading,
    listErr,
    displayRows,

    canSeeNet,

    onSearch,
    onClear,
    onLoadMore,
    disableLoadMore,

    onRowClick,
    onToggleFav,
    clearNonce,
  } = props;

  const allowEmptyRef = useRef(false);
  const lastClearNonceRef = useRef<number | null>(null);

  useEffect(() => {
    if (lastClearNonceRef.current == null) {
      lastClearNonceRef.current = clearNonce;
      return;
    }
    if (clearNonce !== lastClearNonceRef.current) {
      allowEmptyRef.current = true;
      lastClearNonceRef.current = clearNonce;
    }
  }, [clearNonce]);

  const specWheelItems = useMemo(() => {
    return specOptions.length ? specOptions : ["—"];
  }, [specOptions]);
  const thkWheelItems = useMemo(() => {
    return thkOptions.length ? thkOptions : ["—"];
  }, [thkOptions]);
  const matWheelItems = useMemo(() => {
    return matOptions.length ? matOptions : ["—"];
  }, [matOptions]);

  useEffect(() => {
    if (!isMobile) return;
    // 进入详情页时保持“清空态”，不要自动回填首个选项
    if (!qSpec) return;
    if (allowEmptyRef.current && !qSpec) return;
    if (allowEmptyRef.current && qSpec) allowEmptyRef.current = false;
    if (specOptions.length && !specOptions.includes(qSpec)) setQSpec(specOptions[0]);
  }, [isMobile, specOptions, qSpec, setQSpec]);

  useEffect(() => {
    if (!isMobile) return;
    // 进入详情页时保持“清空态”，不要自动回填首个选项
    if (!qThk) return;
    if (allowEmptyRef.current && !qThk) return;
    if (allowEmptyRef.current && qThk) allowEmptyRef.current = false;
    if (thkOptions.length && !thkOptions.includes(qThk)) setQThk(thkOptions[0]);
  }, [isMobile, thkOptions, qThk, setQThk]);

  useEffect(() => {
    if (!isMobile) return;
    // 进入详情页时保持“清空态”，不要自动回填首个选项
    if (!qMat) return;
    if (allowEmptyRef.current && !qMat) return;
    if (allowEmptyRef.current && qMat) allowEmptyRef.current = false;
    if (matOptions.length && !matOptions.includes(qMat)) setQMat(matOptions[0]);
  }, [isMobile, matOptions, qMat, setQMat]);

  const [mobilePickerKey, setMobilePickerKey] = useState<FocusKey>(null);

  // ✅ 修复“点输入框闪一下就没了”
  // 原因：onBlur 触发的延迟关闭 timer 没取消，导致刚 focus 又被旧 timer 关掉
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cancelClose() {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function scheduleClose() {
    cancelClose();
    closeTimer.current = setTimeout(() => {
      setFocusKey(null);
    }, 140);
  }

  useEffect(() => {
    return () => cancelClose();
  }, []);

  const resultText = useMemo(() => {
    if (total) return `${total} 条`;
    if (rowsCount) return `${rowsCount} 条`;
    return "—";
  }, [rowsCount, total]);
  const hideWeightColumn = parseStrategy === "STEEL_HASH_RANGE";
  const isRoundSteel =
    String(productType || "").trim() === "round_steel" ||
    String(productType || "").trim() === "round_gi_steel";
  const thicknessLabel =
    parseStrategy === "STEEL_HASH_RANGE" ? "支重" : isRoundSteel ? "直径" : "厚度";
  const showDesktopWeightColumn =
    showTheoryWeight && displayRows.some((row) => !!getWeightBadgeText(row));
  const columnVisibility = useMemo(() => {
    const hasThickness =
      !hideWeightColumn &&
      displayRows.some((row) => {
        return shouldShowSeparateThicknessColumn(productType, row.thickness);
      });
    const hasMaterial = displayRows.some((row) => !!readDisplayValue(row.material));
    const hasPack = displayRows.some((row) => !!readDisplayValue(row.pack));

    return { hasThickness, hasMaterial, hasPack };
  }, [displayRows, hideWeightColumn, productType]);

  const desktopGridTemplate = [
    "minmax(0,2fr)",
    hideWeightColumn ? "minmax(0,3.4fr)" : "minmax(0,2.6fr)",
    ...(columnVisibility.hasThickness ? ["minmax(88px,1fr)"] : []),
    ...(showDesktopWeightColumn ? ["minmax(112px,1.2fr)"] : []),
    ...(columnVisibility.hasMaterial ? ["minmax(88px,1fr)"] : []),
    ...(columnVisibility.hasPack ? ["minmax(88px,1fr)"] : []),
    "minmax(120px,2fr)",
    "minmax(88px,1fr)",
    "minmax(88px,1fr)",
  ].join(" ");

  if (!show) return null;

  return (
    <div className="mb-12">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 lg:p-6">
        {/* 顶部：标题+结果 */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 text-sm font-extrabold text-gray-900">
            <Search size={16} className="text-gray-500" />
            规格查询
            {quoteLoading ? (
              <span className="text-[11px] text-gray-400 font-semibold flex items-center gap-1">
                <Loader2 className="animate-spin" size={12} /> 载入选项…
              </span>
            ) : null}
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white px-4 py-2 text-center">
            <div className="text-[11px] text-gray-500">结果</div>
            <div className="text-lg font-extrabold text-gray-900 tabular-nums">{resultText}</div>
          </div>
        </div>

        {/* 输入区 */}
        <div className="rounded-2xl border border-gray-200 bg-gray-50/40 p-4">
          <div className="grid grid-cols-12 gap-3 items-end">
            {/* 规格 */}
            <div className="col-span-12 md:col-span-5 relative">
              <div className="text-[11px] text-gray-500 mb-1">规格</div>

              {/* 桌面端：传统输入框 + 下拉 */}
              {!isMobile ? (
                <>
                  <input
                    value={qSpec}
                    onChange={(e) => setQSpec(e.target.value)}
                    placeholder={
                      parseStrategy === "WT"
                        ? "如：145 或 145*1.2"
                        : parseStrategy === "ABC_T"
                          ? "如：80*40*20 或 80*40*20*2.0"
                          : "如：89 / 4寸 / 10#"
                    }
                    className="w-full h-12 bg-white border border-gray-200 rounded-2xl px-4 text-sm outline-none focus:border-blue-300"
                    onFocus={() => {
                      cancelClose();
                      setFocusKey("spec");
                    }}
                    onPointerDown={() => {
                      // ✅ 让"点击输入框"也稳定弹出（不被旧 timer 干掉）
                      cancelClose();
                      setFocusKey("spec");
                    }}
                    onBlur={() => {
                      // ✅ 不立刻关：给 datalist/自定义建议一点点时间
                      scheduleClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") onSearch();
                    }}
                  />

                  {focusKey === "spec" && specOptions.length > 0 && (
                    <ScrollableDropdown
                      options={specOptions}
                      onSelect={(value) => {
                        setQSpec(value);
                        setFocusKey(null);
                      }}
                      placeholder="暂无规格选项"
                    />
                  )}
                </>
              ) : (
                <>
                  <input
                    value={specOptions.length ? qSpec : ""}
                    placeholder="点击选择规格"
                    className="w-full h-12 bg-white border border-gray-200 rounded-2xl px-4 text-sm outline-none focus:border-blue-300 cursor-pointer"
                    onClick={() => setMobilePickerKey((prev) => (prev === "spec" ? null : "spec"))}
                    onFocus={(e) => e.target.blur()}
                    readOnly
                  />
                  {mobilePickerKey === "spec" && (
                    <div className="absolute left-0 right-0 mt-2 rounded-2xl border border-gray-200 bg-white shadow-lg p-2 z-20">
                      <WheelPicker
                        items={specWheelItems}
                        value={specOptions.length ? qSpec : "—"}
                        onChange={(value) => {
                          if (!specOptions.length) return;
                          setQSpec(value);
                        }}
                        onItemClick={(value) => {
                          if (!specOptions.length) return;
                          setQSpec(value);
                          setMobilePickerKey(null);
                        }}
                        itemHeight={36}
                        visibleItemCount={5}
                      />
                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          className="text-xs font-semibold text-blue-600 px-3 py-1 rounded-full hover:bg-blue-50"
                          onClick={() => setMobilePickerKey(null)}
                        >
                          完成
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 厚度 */}
            {!hideWeightColumn && (
              <div className="col-span-12 md:col-span-3 relative">
                <div className="text-[11px] text-gray-500 mb-1">{thicknessLabel}</div>
                {!isMobile ? (
                  <>
                    <input
                      value={qThk}
                      onChange={(e) => setQThk(e.target.value)}
                      placeholder="如：1.2"
                      className="w-full h-12 bg-white border border-gray-200 rounded-2xl px-4 text-sm outline-none focus:border-blue-300"
                      onFocus={() => {
                        cancelClose();
                        setFocusKey("thk");
                      }}
                      onPointerDown={() => {
                        cancelClose();
                        setFocusKey("thk");
                      }}
                      onBlur={() => scheduleClose()}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") onSearch();
                      }}
                    />

                    {focusKey === "thk" && thkOptions.length > 0 && (
                      <ScrollableDropdown
                        options={thkOptions}
                        onSelect={(value) => {
                          setQThk(value);
                          setFocusKey(null);
                        }}
                        placeholder={`暂无${thicknessLabel}选项`}
                      />
                    )}
                  </>
                ) : (
                  <>
                    <input
                      value={thkOptions.length ? qThk : ""}
                      placeholder={`点击选择${thicknessLabel}`}
                      className="w-full h-12 bg-white border border-gray-200 rounded-2xl px-4 text-sm outline-none focus:border-blue-300 cursor-pointer"
                      onClick={() => setMobilePickerKey((prev) => (prev === "thk" ? null : "thk"))}
                      onFocus={(e) => e.target.blur()}
                      readOnly
                    />
                    {mobilePickerKey === "thk" && (
                      <div className="absolute left-0 right-0 mt-2 rounded-2xl border border-gray-200 bg-white shadow-lg p-2 z-20">
                        <WheelPicker
                          items={thkWheelItems}
                          value={thkOptions.length ? qThk : "—"}
                          onChange={(value) => {
                            if (!thkOptions.length) return;
                            setQThk(value);
                          }}
                          onItemClick={(value) => {
                            if (!thkOptions.length) return;
                            setQThk(value);
                            setMobilePickerKey(null);
                          }}
                          itemHeight={36}
                          visibleItemCount={5}
                        />
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            className="text-xs font-semibold text-blue-600 px-3 py-1 rounded-full hover:bg-blue-50"
                            onClick={() => setMobilePickerKey(null)}
                          >
                            完成
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 材质 */}
            <div
              className={`col-span-12 ${hideWeightColumn ? "md:col-span-3" : "md:col-span-2"} relative`}
            >
              <div className="text-[11px] text-gray-500 mb-1">材质</div>
              {!isMobile ? (
                <>
                  <input
                    value={qMat}
                    onChange={(e) => setQMat(e.target.value)}
                    placeholder="如：Q235"
                    className="w-full h-12 bg-white border border-gray-200 rounded-2xl px-4 text-sm outline-none focus:border-blue-300"
                    onFocus={() => {
                      cancelClose();
                      setFocusKey("mat");
                    }}
                    onPointerDown={() => {
                      cancelClose();
                      setFocusKey("mat");
                    }}
                    onBlur={() => scheduleClose()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") onSearch();
                    }}
                  />

                  {focusKey === "mat" && matOptions.length > 0 && (
                    <ScrollableDropdown
                      options={matOptions}
                      onSelect={(value) => {
                        setQMat(value);
                        setFocusKey(null);
                      }}
                      placeholder="暂无材质选项"
                    />
                  )}
                </>
              ) : (
                <>
                  <input
                    value={matOptions.length ? qMat : ""}
                    placeholder="点击选择材质"
                    className="w-full h-12 bg-white border border-gray-200 rounded-2xl px-4 text-sm outline-none focus:border-blue-300 cursor-pointer"
                    onClick={() => setMobilePickerKey((prev) => (prev === "mat" ? null : "mat"))}
                    onFocus={(e) => e.target.blur()}
                    readOnly
                  />
                  {mobilePickerKey === "mat" && (
                    <div className="absolute left-0 right-0 mt-2 rounded-2xl border border-gray-200 bg-white shadow-lg p-2 z-20">
                      <WheelPicker
                        items={matWheelItems}
                        value={matOptions.length ? qMat : "—"}
                        onChange={(value) => {
                          if (!matOptions.length) return;
                          setQMat(value);
                        }}
                        itemHeight={36}
                        visibleItemCount={5}
                      />
                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          className="text-xs font-semibold text-blue-600 px-3 py-1 rounded-full hover:bg-blue-50"
                          onClick={() => setMobilePickerKey(null)}
                        >
                          完成
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 按钮 */}
            <div className={`col-span-12 ${hideWeightColumn ? "md:col-span-4" : "md:col-span-2"}`}>
              <div className="md:pt-[18px]">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={onSearch}
                    disabled={listLoading}
                    className="h-12 rounded-2xl bg-blue-600 text-white font-extrabold text-sm disabled:opacity-60 active:scale-[0.99] inline-flex items-center justify-center leading-none"
                  >
                    {listLoading ? "查询…" : "查询"}
                  </button>
                  <button
                    onClick={onClear}
                    className="h-12 rounded-2xl border border-gray-200 bg-white text-gray-700 font-bold text-sm hover:border-blue-200 hover:text-blue-700 transition inline-flex items-center justify-center leading-none"
                  >
                    清空
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 text-[11px] text-gray-500">
            查询语句：
            <span className="ml-2 font-mono text-gray-800 bg-white border border-gray-200 px-2 py-0.5 rounded">
              {finalQText || "（空）"}
            </span>
          </div>
        </div>

        {listErr && (
          <div className="mt-3 text-[12px] text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
            {listErr}
          </div>
        )}

        {/* 列表 */}
        <div className="mt-5">
          {/* 手机端卡片 */}
          <div className="md:hidden space-y-3">
            {listLoading && displayRows.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-gray-500 flex items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-white">
                <Loader2 className="animate-spin" size={18} />
                加载中…
              </div>
            ) : displayRows.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-gray-500 rounded-2xl border border-gray-100 bg-white">
                暂无数据（请确认该产品类型已有快照/矩阵数据）
              </div>
            ) : (
              displayRows.map((rr, idx) => {
                const tax = typeof rr.priceTax === "number" ? rr.priceTax : null;
                const net = canSeeNet
                  ? typeof rr.priceNet === "number"
                    ? rr.priceNet
                    : tax
                      ? toNetFromTax(tax)
                      : null
                  : null;

                const wh = strOrEmpty(rr.warehouseName) || "—";
                const spec = strOrEmpty(rr.spec) || "—";
                const weightText = showTheoryWeight ? getWeightBadgeText(rr) : null;
                const thk =
                  parseStrategy === "STEEL_HASH_RANGE"
                    ? weightText || "—"
                    : rr.thickness != null
                      ? String(rr.thickness)
                      : "—";
                const mat = readDisplayValue(rr.material) || "—";
                const pack = readDisplayValue(rr.pack) || "—";
                const fav = !!rr.is_favorite;

                // ✅ key 修复：同一 spec/thk/mat 在不同仓库会重复，所以必须拼仓库/索引
                const baseKey = String(rr.key || `K:${spec}|T:${thk}|M:${mat}`);
                const reactKey = `${baseKey}__${wh}__${idx}`;

                return (
                  <div
                    key={reactKey}
                    className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm active:scale-[0.99] transition"
                    onClick={() => onRowClick(rr)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-gray-900 truncate">{wh}</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full text-xs font-bold">
                            {renderPriceSpecWithThickness({
                              productType,
                              spec,
                              thickness: thk,
                            })}
                          </span>
                          {columnVisibility.hasThickness && (
                            <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2.5 py-1 rounded-full text-xs font-bold">
                              {thicknessLabel} {thk}
                            </span>
                          )}
                          {columnVisibility.hasMaterial && (
                            <span className="inline-flex items-center bg-slate-50 text-gray-700 px-2.5 py-1 rounded-full text-xs font-bold border border-gray-100">
                              {mat}
                            </span>
                          )}
                          {columnVisibility.hasPack && (
                            <span className="inline-flex items-center bg-sky-50 text-sky-700 px-2.5 py-1 rounded-full text-xs font-bold border border-sky-100">
                              {pack}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[11px] text-gray-500">含税</div>
                        <div className="text-lg font-extrabold text-red-600 tabular-nums">
                          {tax != null ? `¥${formatCNY(tax)}` : "—"}
                        </div>
                        <div className="mt-1 text-[11px] text-gray-600 tabular-nums">
                          不含税：{canSeeNet ? (net != null ? formatCNY(net) : "—") : "登录"}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        {weightText ? (
                          <span className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                            理论重量 {weightText}
                          </span>
                        ) : null}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFav(rr);
                        }}
                        className={[
                          "inline-flex items-center justify-center px-4 py-2 rounded-full text-xs font-extrabold border transition",
                          fav
                            ? "bg-red-50 text-red-600 border-red-200 active:bg-red-100"
                            : "bg-white text-gray-700 border-gray-200 active:border-blue-200 active:text-blue-700",
                        ].join(" ")}
                      >
                        {fav ? "已藏" : "收藏"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 电脑端表格 */}
          <div className="hidden md:block rounded-2xl border border-gray-100 overflow-hidden">
            <div
              className="grid bg-gray-50 text-xs text-gray-500 font-semibold px-4 py-3 gap-x-3"
              style={{ gridTemplateColumns: desktopGridTemplate }}
            >
              <div>仓库</div>
              <div>规格</div>
              {columnVisibility.hasThickness && <div>{thicknessLabel}</div>}
              {showDesktopWeightColumn && <div>理论重量</div>}
              {columnVisibility.hasMaterial && <div>材质</div>}
              {columnVisibility.hasPack && <div>支/件</div>}
              <div className="text-right">含税价</div>
              <div className="text-right">不含税</div>
              <div className="text-right">收藏</div>
            </div>

            <div className="divide-y divide-gray-100">
              {listLoading && displayRows.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-gray-500 flex items-center justify-center gap-2">
                  <Loader2 className="animate-spin" size={18} />
                  加载中…
                </div>
              ) : displayRows.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-gray-500">
                  暂无数据（请确认该产品类型已有快照/矩阵数据）
                </div>
              ) : (
                displayRows.map((rr, idx) => {
                  const tax = typeof rr.priceTax === "number" ? rr.priceTax : null;
                  const net = canSeeNet
                    ? typeof rr.priceNet === "number"
                      ? rr.priceNet
                      : tax
                        ? toNetFromTax(tax)
                        : null
                    : null;

                  const wh = strOrEmpty(rr.warehouseName) || "—";
                  const spec = strOrEmpty(rr.spec) || "—";
                  const weightText = showTheoryWeight ? getWeightBadgeText(rr) : null;
                  const thk =
                    parseStrategy === "STEEL_HASH_RANGE"
                      ? weightText || "—"
                      : rr.thickness != null
                        ? String(rr.thickness)
                        : "—";
                  const mat = readDisplayValue(rr.material) || "—";
                  const pack = readDisplayValue(rr.pack) || "—";
                  const fav = !!rr.is_favorite;

                  // ✅ 修复报错：React key 不能重复（同一 spec/thk/mat 在不同仓库会重复）
                  const baseKey = String(rr.key || `K:${spec}|T:${thk}|M:${mat}`);
                  const reactKey = `${baseKey}__${wh}__${idx}`;

                  return (
                    <div
                      key={reactKey}
                      className="grid px-4 py-3 text-sm hover:bg-blue-50/40 transition cursor-pointer gap-x-3"
                      style={{ gridTemplateColumns: desktopGridTemplate }}
                      onClick={() => onRowClick(rr)}
                      title="点击回填到上方价格卡片"
                    >
                      <div className="font-semibold text-gray-900 truncate">{wh}</div>
                      <div>
                        <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2 py-1 rounded-full text-xs font-bold">
                          {renderPriceSpecWithThickness({
                            productType,
                            spec,
                            thickness: thk,
                          })}
                        </span>
                        {!showDesktopWeightColumn && weightText ? (
                          <span className="ml-2 inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                            {weightText}
                          </span>
                        ) : null}
                      </div>
                      {columnVisibility.hasThickness && (
                        <div>
                          <span className="inline-flex items-center bg-gray-100 text-gray-800 px-2 py-1 rounded-full text-xs font-bold">
                            {thk}
                          </span>
                        </div>
                      )}
                      {showDesktopWeightColumn && (
                        <div>
                          {weightText ? (
                            <span className="inline-flex items-center rounded-full border border-emerald-100 bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                              {weightText}
                            </span>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </div>
                      )}
                      {columnVisibility.hasMaterial && (
                        <div className="font-semibold text-gray-700 truncate">{mat}</div>
                      )}
                      {columnVisibility.hasPack && (
                        <div className="font-semibold text-sky-700 truncate">{pack}</div>
                      )}
                      <div className="text-right font-extrabold text-red-600 tabular-nums">
                        {tax != null ? `¥${formatCNY(tax)}` : "—"}
                      </div>
                      <div className="text-right text-xs text-gray-600 tabular-nums">
                        {canSeeNet ? (net != null ? formatCNY(net) : "—") : "登录"}
                      </div>
                      <div className="text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFav(rr);
                          }}
                          className={[
                            "inline-flex items-center justify-center px-3 py-1.5 rounded-full text-xs font-bold border transition",
                            fav
                              ? "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"
                              : "bg-white text-gray-600 border-gray-200 hover:border-blue-200 hover:text-blue-700",
                          ].join(" ")}
                        >
                          {fav ? "已藏" : "收藏"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* footer */}
        <div className="mt-4 flex items-center justify-between text-xs text-gray-500">
          <div>
            {displayRows.length ? (
              <span>
                已加载 <span className="font-bold text-gray-800">{displayRows.length}</span> 条
                {total ? ` / 共 ${total} 条` : ""}
              </span>
            ) : (
              <span>—</span>
            )}
          </div>

          <button
            onClick={onLoadMore}
            disabled={listLoading || disableLoadMore}
            className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 font-bold disabled:opacity-50 hover:border-blue-200 hover:text-blue-700 transition"
          >
            {disableLoadMore ? "没有更多" : listLoading ? "加载中…" : "加载更多"}
          </button>
        </div>
      </div>
    </div>
  );
}
