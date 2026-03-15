// src/components/product-detail/ProductRightPanel.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { TrendingDown, TrendingUp, CheckCircle2, Share2 } from "lucide-react";
import WarehouseMapButton from "@/components/common/WarehouseMapButton";
import Link from "next/link";
import { formatPhoneDisplay, useSiteSettings } from "@/hooks/useSiteSettings";

import { getWeightDisplayForCard, isMeterOnlySteelType, isPipeType, isProfileType } from "@/lib/weightCalc";
import { buildSteelHashRangeCandidates, getSteelHashRangeWeight } from "@/lib/specParser";

function formatCNY(n: number) {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(n);
}

// ✅ 执行标准格式净化：GB/ T2518-2019 -> GB/T 2518-2019；GB/T3524-2015 -> GB/T 3524-2015
function normalizeStandardCode(input?: string | null) {
  let s = String(input ?? "").trim();
  if (!s) return "";

  s = s.replace(/（/g, "(").replace(/）/g, ")").replace(/[—–−]/g, "-").replace(/\s+/g, " ");
  s = s.replace(/\b([A-Za-z]{1,4})\s*\/\s*T\b/g, (_m, p1) => `${p1.toUpperCase()}/T`);
  s = s.replace(/\b([A-Za-z]{1,4}\/T)\s*([0-9])/g, (_m, p1, p2) => `${p1.toUpperCase()} ${p2}`);
  s = s.replace(/^[a-z]+/i, (m) => m.toUpperCase());
  return s.trim();
}

function buildProfileSpecCandidates(specRaw: string): string[] {
  const s = String(specRaw || "").trim();
  if (!s) return [];
  if (s.includes("#")) return buildSteelHashRangeCandidates(s);
  const out = [s];

  // 兼容型钢两种写法：5#17-17.5 <-> 5#*17-17.5
  const addStar = s.match(/^([0-9]+(?:\.[0-9]+)?#)([^*].+)$/);
  if (addStar) out.push(`${addStar[1]}*${addStar[2]}`);

  out.push(s.replace(/#\*/g, "#"));
  return Array.from(new Set(out.filter(Boolean)));
}

export type RightPanelPriceState = {
  loading: boolean;
  taxIncluded: number | null;
  net: number | null;
  updatedAt: string | null;
  unit: string | null;
  warehouseName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export default function ProductRightPanel(props: {
  productId: number;
  productName: string;

  /** ✅ 产品词典 code（非常关键：用于重量规则判断 & weights 跳转） */
  productType: string;

  currentDate: string;
  modelText: string;
  materialDisplay: string;

  // meta rows
  standardText: string;
  standardCode?: string | null;
  standardSlug?: string | null;
  standardTitle?: string | null;

  materialText: string;
  warehouseText: string;

  // price
  priceState: RightPanelPriceState;
  priceTrend?: "up" | "down" | null;
  canSeeNet: boolean;
  netPrice: number | null;
  isAuthed: boolean | null;

  // geo
  warehouseLat: number | null;
  warehouseLng: number | null;
  userLat: number | null;
  userLng: number | null;

  // actions
  onLoginClick: () => void;
  onCallClick: () => void;
  onWechatClick: () => void;

  // modal control
  showPhone: boolean;
  setShowPhone: (v: boolean) => void;
  showQR: boolean;
  setShowQR: (v: boolean) => void;

  // call behavior
  isMobile: boolean;
}) {
  const {
    productName,
    productType,
    modelText,

    standardText,
    standardCode,
    standardSlug,
    standardTitle,

    materialText,
    warehouseText,
    priceState,
    priceTrend,
    canSeeNet,
    netPrice,
    isAuthed,

    warehouseLat,
    warehouseLng,
    userLat,
    userLng,

    onLoginClick,
    onCallClick,
    onWechatClick,
  } = props;

  const { settings } = useSiteSettings();
  const phoneList = settings?.phone_list?.length ? settings.phone_list : ["15620702717"];
  const phoneDisplay = phoneList.map(formatPhoneDisplay).join(", ");

  const stdCodeRaw = String(standardCode || "").trim();
  const stdSlug = String(standardSlug || "").trim();
  const stdTextRaw = String(standardText || "").trim();
  const stdTitle = String(standardTitle || "").trim();

  const stdCode = normalizeStandardCode(stdCodeRaw);
  const stdText = normalizeStandardCode(stdTextRaw) || stdTextRaw;
  const stdDisplay = stdCode || stdText || "";

  const stdHref = stdSlug
    ? `/standards/${encodeURIComponent(stdSlug)}`
    : stdCode
      ? `/standards/${encodeURIComponent(stdCode)}`
      : stdTextRaw
        ? `/standards/${encodeURIComponent(stdTextRaw)}`
        : "";

  const stdTooltip = stdTitle || stdTextRaw || stdCodeRaw || "点击查看执行标准说明";

  const [tableWeight, setTableWeight] = useState<{
    loading: boolean;
    weightPerMeter: number | null;
    weightPerPiece: number | null;
  }>({ loading: false, weightPerMeter: null, weightPerPiece: null });

  useEffect(() => {
    const pt = String(productType || "").trim();
    const spec = String(modelText || "").trim();
    if (!pt || !spec) {
      setTableWeight({ loading: false, weightPerMeter: null, weightPerPiece: null });
      return;
    }

    let alive = true;
    setTableWeight((s) => ({ ...s, loading: true }));
    const specCandidates = isProfileType(pt) ? buildProfileSpecCandidates(spec) : [spec];
    const run = async () => {
      try {
        for (const candidate of specCandidates) {
          const res = await fetch(
            `/api/public/weight-by-spec?productType=${encodeURIComponent(pt)}&spec=${encodeURIComponent(candidate)}`,
            {
              cache: "no-store",
              credentials: "include",
            }
          );
          const json = await res.json().catch(() => null);
          const data = json?.ok ? json?.data : null;
          const wpm = Number(data?.weightPerMeter);
          const wpp = Number(data?.weightPerPiece);
          const hitWpm = Number.isFinite(wpm) && wpm > 0 ? wpm : null;
          const hitWpp = Number.isFinite(wpp) && wpp > 0 ? wpp : null;
          if (hitWpm != null || hitWpp != null) {
            if (!alive) return;
            setTableWeight({
              loading: false,
              weightPerMeter: hitWpm,
              weightPerPiece: hitWpp,
            });
            return;
          }
        }
        if (!alive) return;
        setTableWeight({ loading: false, weightPerMeter: null, weightPerPiece: null });
      } catch {
        if (!alive) return;
        setTableWeight({ loading: false, weightPerMeter: null, weightPerPiece: null });
      }
    };
    void run();

    return () => {
      alive = false;
    };
  }, [modelText, productType]);

  const weight = useMemo(() => {
    const pipe = isPipeType(productType);
    const profile = isProfileType(productType);
    const meterOnlySteel = isMeterOnlySteelType(productType);
    const isCzSteel = productType === "c_steel" || productType === "z_steel";
    const directProfileWeight = profile ? getSteelHashRangeWeight(modelText) : null;

    if (directProfileWeight != null && !isCzSteel && !meterOnlySteel) {
      return {
        ok: true as const,
        mode: "kg_per_pc" as const,
        value: directProfileWeight,
        label: `${directProfileWeight.toFixed(3)} kg/支`,
      };
    }

    if (tableWeight.weightPerMeter != null || tableWeight.weightPerPiece != null) {
      if (pipe) {
        const lengthM = 6;
        const kgpc =
          tableWeight.weightPerPiece != null
            ? tableWeight.weightPerPiece
            : (tableWeight.weightPerMeter || 0) * lengthM;
        return {
          ok: true as const,
          mode: "kg_per_pc" as const,
          value: kgpc,
          label: `${kgpc.toFixed(2)} kg/支`,
          lengthM,
        };
      }

      // 型钢详情卡片展示“支重”口径（kg/支）
      // 但 C/Z 型钢属于基础价格类，按米重口径展示（kg/m）
      if (profile && !isCzSteel && !meterOnlySteel) {
        const kgpc =
          tableWeight.weightPerPiece != null
            ? tableWeight.weightPerPiece
            : (tableWeight.weightPerMeter || 0);
        return {
          ok: true as const,
          mode: "kg_per_pc" as const,
          value: kgpc,
          label: `${kgpc.toFixed(3)} kg/支`,
        };
      }

      const kgm =
        tableWeight.weightPerMeter != null
          ? tableWeight.weightPerMeter
          : (tableWeight.weightPerPiece || 0) / 6;
      return {
        ok: true as const,
        mode: "kg_per_m" as const,
        value: kgm,
        label: `${kgm.toFixed(3)} kg/m`,
      };
    }

    // 型钢只读表：无表值不做函数兜底
    if (profile && !meterOnlySteel) return { ok: false as const, reason: "暂无理论重量" };

    try {
      return getWeightDisplayForCard({
        productCode: productType,
        spec: modelText,
        defaultPipeLengthM: 6,
      });
    } catch {
      return { ok: false as const, reason: "无法计算" };
    }
  }, [modelText, productType, tableWeight.weightPerMeter, tableWeight.weightPerPiece]);

  const weightHref = "/weights/universal";

  // ✅ 统一 label 宽度：让 “：” 后的值完美对齐
  const Label = ({ children }: { children: React.ReactNode }) => (
    <span className="inline-block w-24 text-gray-500 font-medium">{children}</span>
  );

  return (
    <div className="bg-white rounded-2xl p-5 lg:p-6 shadow-sm border border-gray-100 flex-1 h-full flex flex-col relative">
      <div className="min-h-0">
        {/* Header */}
        <div className="mb-4 relative z-10">
          <div className="flex justify-between items-start gap-2 mb-1.5">
            <h1 className="text-2xl lg:text-3xl font-bold text-gray-900 leading-tight tracking-tight">
              {productName}
            </h1>
            <span className="bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full text-xs font-bold border border-emerald-100 shrink-0 flex items-center gap-1.5 shadow-sm mt-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              现货
            </span>
          </div>
        </div>

        {/* Price */}
        <div className="bg-gradient-to-br from-slate-50 to-white rounded-xl p-4 border border-slate-200 mb-4 relative group hover:border-blue-200 transition-all shadow-sm">
          {priceTrend ? (
            <div
              className={`absolute top-2 right-2 transition-colors pointer-events-none ${
                priceTrend === "up"
                  ? "text-red-100 group-hover:text-red-50"
                  : "text-slate-100 group-hover:text-blue-50"
              }`}
            >
              {priceTrend === "up" ? <TrendingUp size={70} /> : <TrendingDown size={70} />}
            </div>
          ) : null}

          <div className="relative z-10 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-xs font-medium">今日指导价</span>
              <span className="text-[10px] text-orange-600 bg-orange-50 border border-orange-100 px-1.5 py-0.5 rounded font-bold uppercase">
                Real-time
              </span>
            </div>

            <div className="flex flex-wrap items-end gap-x-2 gap-y-1 whitespace-nowrap">
              <span className="text-lg font-bold text-red-600 leading-none">¥</span>

              {priceState.loading ? (
                <div className="h-9 w-28 bg-gray-200 rounded animate-pulse my-1" />
              ) : priceState.taxIncluded != null ? (
                <span
                  className="font-bold text-red-600 font-mono tracking-tighter leading-none"
                  style={{ fontSize: "clamp(32px, 7.2vw, 48px)" }}
                >
                  {formatCNY(priceState.taxIncluded)}
                </span>
              ) : (
                <span className="text-2xl font-bold text-gray-700 leading-none py-2">一单一议</span>
              )}

              <span className="text-gray-500 text-xs font-medium mb-1">
                /{priceState.unit || "吨"}
              </span>

              {!priceState.loading && (
                <>
                  {canSeeNet && netPrice != null ? (
                    <span className="text-[11px] text-gray-600 bg-white/70 border border-gray-200 px-3 py-1 rounded-full shadow-sm">
                      不含税 {formatCNY(netPrice)}
                    </span>
                  ) : isAuthed === false ? (
                    <button
                      onClick={onLoginClick}
                      className="text-[11px] text-gray-500 bg-white/70 border border-gray-200 px-3 py-1 rounded-full hover:border-blue-200 hover:text-blue-600 transition shadow-sm"
                    >
                      登录看不含税
                    </button>
                  ) : null}
                </>
              )}
            </div>

            <div className="flex justify-between items-end border-t border-slate-200/60 pt-3 mt-1">
              <div className="text-xs text-gray-600">
                型号：
                <span className="font-semibold text-gray-900 bg-gray-100 px-1 py-0.5 rounded">
                  {modelText}
                </span>
              </div>

              <span className="text-[10px] text-red-600 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded-full flex items-center gap-1 font-bold">
                <CheckCircle2 size={9} /> 含13%专票
              </span>
            </div>
          </div>
        </div>

        {/* Info list (aligned) */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/30 text-sm overflow-hidden">
          {/* 理论重量 */}
          <div className="px-4 py-3 hover:bg-white transition-colors border-b border-gray-100">
            <Link href={weightHref} className="flex items-center justify-between gap-3 group">
              <span className="text-gray-900 font-semibold truncate">
                <Label>理论重量：</Label>
                <span>{weight.ok ? weight.label : "—"}</span>
              </span>
              <span className="shrink-0 text-xs font-bold text-blue-700 group-hover:underline">
                去计算 →
              </span>
            </Link>
          </div>

          {/* 材质牌号 */}
          <div className="px-4 py-3 hover:bg-white transition-colors border-b border-gray-100">
            <span className="text-gray-900 font-semibold">
              <Label>材质牌号：</Label>
              <span>{materialText || "—"}</span>
            </span>
          </div>

          {/* 执行标准 */}
          <div className="px-4 py-3 hover:bg-white transition-colors border-b border-gray-100">
            {stdDisplay ? (
              stdHref ? (
                <Link
                  href={stdHref}
                  className="flex items-center justify-between gap-3 hover:text-blue-700 transition"
                  title={stdTooltip}
                >
                  <span className="text-gray-900 font-semibold truncate">
                    <Label>执行标准：</Label>
                    <span>{stdDisplay}</span>
                  </span>
                  <span className="shrink-0 text-gray-400 font-bold">›</span>
                </Link>
              ) : (
                <div className="flex items-center justify-between gap-3" title={stdTooltip}>
                  <span className="text-gray-900 font-semibold truncate">
                    <Label>执行标准：</Label>
                    <span>{stdDisplay}</span>
                  </span>
                  <span className="shrink-0 text-gray-300 font-bold">›</span>
                </div>
              )
            ) : (
              <span className="text-gray-900 font-semibold">
                <Label>执行标准：</Label>
                <span>—</span>
              </span>
            )}
          </div>

          {/* 仓库/产地 */}
          <div className="px-4 py-3 hover:bg-white transition-colors">
            <span className="text-gray-900 font-semibold">
              <Label>仓库/产地：</Label>
              <span>{warehouseText || "—"}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Buttons */}
      <div className="grid grid-cols-4 gap-2 pt-4 border-t border-gray-100 mt-4">
        <div className="col-span-1 flex items-center justify-center rounded-xl border border-gray-200 bg-white shadow-sm">
          <WarehouseMapButton
            title="仓库位置 / 导航"
            warehouseName={warehouseText || "仓库"}
            warehouseLat={warehouseLat}
            warehouseLng={warehouseLng}
            userLat={userLat}
            userLng={userLng}
          />
        </div>

        <button
          onClick={onCallClick}
          className="col-span-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl py-2.5 font-bold shadow-md shadow-amber-100 hover:shadow-lg transition-all active:scale-[0.98] flex flex-col items-center justify-center leading-none gap-0.5"
        >
          <span className="text-sm">电话咨询</span>
          <span className="text-[10px] opacity-90 font-mono tracking-wide scale-90">
            {phoneDisplay}
          </span>
        </button>

        <button
          onClick={onWechatClick}
          className="col-span-1 flex flex-col items-center justify-center bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 rounded-xl py-2 transition active:scale-[0.98] group"
        >
          <Share2 size={18} className="group-hover:scale-110 transition-transform mb-0.5" />
          <span className="text-[10px] font-medium">微信</span>
        </button>
      </div>
    </div>
  );
}
