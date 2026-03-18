// src/app/(site)/weights/[slug]/WeightCalculatorClient.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getProductLabel, resolveProductCode } from "@/lib/productCatalog";
import { resolveSteelWeight } from "@/lib/steelWeight";

interface WeightConfig {
  type?: string;
  defaults?: {
    L_m?: number;
  };
}

type Props = {
  slug: string;
  configJson: WeightConfig;
};

function toNum(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function FieldLabel({ title, tip }: { title: string; tip?: string }) {
  return (
    <div className="text-xs font-bold text-gray-700">
      {title}
      {tip ? <span className="text-[11px] text-gray-400 font-normal ml-2">{tip}</span> : null}
    </div>
  );
}

export default function WeightCalculatorClient({ slug, configJson }: Props) {
  const searchParams = useSearchParams();
  const type = String(configJson?.type || "").trim();
  const isSection = type === "section_table";
  const querySpec = String(searchParams.get("spec") || searchParams.get("q") || "").trim();
  const queryLen = String(searchParams.get("len") || "").trim();
  const queryKind = String(searchParams.get("kind") || "").trim();
  const queryProductType = resolveProductCode(searchParams.get("productType") || searchParams.get("code"));

  // 通用输入
  const [W, setW] = useState(""); // mm
  const [T, setT] = useState(""); // mm
  const [D, setD] = useState(""); // mm
  const [A, setA] = useState(""); // mm
  const [B, setB] = useState(""); // mm
  const [L, setL] = useState("6"); // m
  const [stripWidth, setStripWidth] = useState(""); // mm
  const [model, setModel] = useState("");

  // 型钢理论表查询
  const [q, setQ] = useState("");
  const [sectionProductType, setSectionProductType] = useState("");
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  // 默认长度（如果 config 给了）
  useEffect(() => {
    const d = toNum(configJson?.defaults?.L_m, 0);
    if (d > 0) setL(String(d));
    else setL("6");
  }, [slug, configJson]);

  useEffect(() => {
    const normalizedSpec = querySpec.replace(/[×xX]/g, "*");
    const numbers = (normalizedSpec.match(/\d+(?:\.\d+)?/g) || []).map(Number);

    if (type === "strip") {
      setW(numbers[0] ? String(numbers[0]) : "");
      setT(numbers[1] ? String(numbers[1]) : "");
      return;
    }

    if (type === "round_pipe") {
      setD(numbers[0] ? String(numbers[0]) : "");
      setT(numbers[1] ? String(numbers[1]) : "");
      if (queryLen) setL(queryLen);
      return;
    }

    if (type === "square_tube") {
      setA(numbers[0] ? String(numbers[0]) : "");
      setT(numbers[2] ? String(numbers[2]) : numbers[1] ? String(numbers[1]) : "");
      if (queryLen) setL(queryLen);
      return;
    }

    if (type === "rect_tube") {
      setA(numbers[0] ? String(numbers[0]) : "");
      setB(numbers[1] ? String(numbers[1]) : "");
      setT(numbers[2] ? String(numbers[2]) : "");
      if (queryLen) setL(queryLen);
      return;
    }

    if (type === "cz_purlin") {
      const parts = normalizedSpec.split("*").filter(Boolean);
      if (parts.length >= 2) {
        setModel(parts.slice(0, -1).join("*"));
        setT(parts[parts.length - 1] || "");
      }
      return;
    }

    if (isSection) {
      setQ(querySpec);
      setSectionProductType(queryProductType || "");
    }
  }, [isSection, queryLen, queryProductType, querySpec, type]);

  const result = useMemo(() => {
    if (!type) return null;

    if (type === "strip") {
      return resolveSteelWeight({
        productType: "strip_hot",
        dimensions: { widthMm: toNum(W, 0), thicknessMm: toNum(T, 0) },
      });
    }

    if (type === "round_pipe") {
      return resolveSteelWeight({
        productType: "pipe_gi",
        dimensions: { outerDiameterMm: toNum(D, 0), thicknessMm: toNum(T, 0) },
        lengthMeter: toNum(L, 6),
      });
    }

    if (type === "square_tube") {
      return resolveSteelWeight({
        productType: "square_rect_pipe",
        dimensions: { sideAMm: toNum(A, 0), sideBMm: toNum(A, 0), thicknessMm: toNum(T, 0) },
        lengthMeter: toNum(L, 6),
      });
    }

    if (type === "rect_tube") {
      return resolveSteelWeight({
        productType: "square_rect_pipe",
        dimensions: { sideAMm: toNum(A, 0), sideBMm: toNum(B, 0), thicknessMm: toNum(T, 0) },
        lengthMeter: toNum(L, 6),
      });
    }

    if (type === "cz_purlin") {
      const sw = toNum(stripWidth, 0);
      const thickness = toNum(T, 0);
      if (sw <= 0 || thickness <= 0) return null;
      return resolveSteelWeight({
        productType: "strip_hot",
        dimensions: { widthMm: sw, thicknessMm: thickness },
      });
    }

    return null;
  }, [type, W, T, D, A, B, L, stripWidth]);

  // 型钢查询：输入后 300ms 请求一次
  useEffect(() => {
    if (!isSection) return;

    const keyword = q.trim();
    if (!keyword) {
      setRows([]);
      return;
    }

    const t = setTimeout(async () => {
      try {
        setLoading(true);
        const sp = new URLSearchParams();
        sp.set("q", keyword);
        if (queryKind) sp.set("kind", queryKind);
        if (sectionProductType) sp.set("productType", sectionProductType);
        const resp = await fetch(`/api/public/weights/section-lookup?${sp.toString()}`, {
          cache: "no-store",
        });
        const data = await resp.json();
        setRows(Array.isArray(data?.rows) ? data.rows : []);
      } catch {
        setRows([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(t);
  }, [isSection, q, queryKind, sectionProductType]);

  const headerHint = useMemo(() => {
    if (!type) return "此页面缺少 configJson.type（请检查 weight_formula_page.configJson）";
    if (type === "strip") return "带钢/卷板：输入宽度(mm) 与 厚度(mm)，输出米重 kg/m";
    if (type === "round_pipe") return "圆管：输入外径(mm) 与 壁厚(mm)，默认 6m 输出支重";
    if (type === "square_tube") return "方管：输入边长(mm) 与 壁厚(mm)，默认 6m 输出支重";
    if (type === "rect_tube") return "矩形管：输入长边/短边(mm) 与 壁厚(mm)，默认 6m 输出支重";
    if (type === "cz_purlin") return "C/Z：输入展开宽(mm) 与 厚度(mm)，输出米重 kg/m（理论估算）";
    if (type === "section_table") return "角钢/槽钢/工字钢/H：输入 #号/规格，快速查询理论 kg/m";
    return "请输入参数进行计算";
  }, [type]);

  return (
    <div>
      <div className="text-xs text-gray-500 mb-4">{headerHint}</div>

      {/* section table */}
      {isSection ? (
        <div className="space-y-3">
          <div>
            <FieldLabel title="规格/#号" tip="例如：10#、12.6#、50*50*5、H200*200" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="输入 #号 或 规格…"
              className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
            />
          </div>

          <div className="rounded-xl border border-gray-100 bg-slate-50/40 p-3">
            {loading ? (
              <div className="text-xs text-gray-500">查询中…</div>
            ) : rows.length ? (
              <div className="space-y-2">
                {rows.slice(0, 10).map((r: Record<string, unknown>) => (
                  <div
                    key={String(r.id)}
                    className="flex items-center justify-between gap-3 bg-white border border-gray-100 rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-gray-900 truncate">
                        {String(r.spec)}
                        <span className="text-xs font-normal text-gray-400 ml-2">
                          {getProductLabel(
                            String(r.productType || sectionProductType || r.kind || "")
                          ) || "型钢"}
                        </span>
                      </div>
                      {r.alias ? (
                        <div className="text-[11px] text-gray-400 mt-0.5 truncate">
                          别名：{String(r.alias)}
                        </div>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-right">
                      {typeof r.kgPerM === "number" ? (
                        <>
                          <div className="text-sm font-extrabold text-emerald-700">
                            {Number(r.kgPerM).toFixed(3)} kg/m
                          </div>
                          <div className="text-[11px] text-gray-400">理论米重</div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-extrabold text-amber-700">
                            {String(r.note || "待补充")}
                          </div>
                          <div className="text-[11px] text-gray-400">理论重量</div>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-gray-500">
                暂无匹配结果。你可以先补充 <code>section_weight_row</code> 理论表数据。
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* calculators */}
      {!isSection ? (
        <div className="space-y-4">
          {type === "strip" ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel title="宽度 W (mm)" />
                <input
                  value={W}
                  onChange={(e) => setW(e.target.value)}
                  placeholder="例如 295"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="厚度 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 2.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>
          ) : null}

          {type === "round_pipe" ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel title="外径 D (mm)" />
                <input
                  value={D}
                  onChange={(e) => setD(e.target.value)}
                  placeholder="例如 48"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="壁厚 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 3.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="长度 L (m)" tip="默认 6" />
                <input
                  value={L}
                  onChange={(e) => setL(e.target.value)}
                  placeholder="6"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>
          ) : null}

          {type === "square_tube" ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel title="边长 A (mm)" />
                <input
                  value={A}
                  onChange={(e) => setA(e.target.value)}
                  placeholder="例如 50"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="壁厚 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 2.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="长度 L (m)" tip="默认 6" />
                <input
                  value={L}
                  onChange={(e) => setL(e.target.value)}
                  placeholder="6"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>
          ) : null}

          {type === "rect_tube" ? (
            <div className="grid grid-cols-4 gap-3">
              <div>
                <FieldLabel title="长边 A (mm)" />
                <input
                  value={A}
                  onChange={(e) => setA(e.target.value)}
                  placeholder="例如 80"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="短边 B (mm)" />
                <input
                  value={B}
                  onChange={(e) => setB(e.target.value)}
                  placeholder="例如 40"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="壁厚 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 2.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="长度 L (m)" tip="默认 6" />
                <input
                  value={L}
                  onChange={(e) => setL(e.target.value)}
                  placeholder="6"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
            </div>
          ) : null}

          {type === "cz_purlin" ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel title="型号（可选）" tip="例如 80*40*20" />
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="可不填"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="展开宽 stripWidth (mm)" />
                <input
                  value={stripWidth}
                  onChange={(e) => setStripWidth(e.target.value)}
                  placeholder="例如 215"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>
              <div>
                <FieldLabel title="厚度 T (mm)" />
                <input
                  value={T}
                  onChange={(e) => setT(e.target.value)}
                  placeholder="例如 2.5"
                  className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
                />
              </div>

              {model ? (
                <div className="col-span-3 text-[11px] text-gray-500">
                  当前输入型号：<span className="font-mono text-gray-700">{model}</span>
                  （仅展示，不参与计算）
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Output */}
          <div className="rounded-2xl border border-gray-100 bg-slate-50/40 p-4">
            {result ? (
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-gray-500">结果（理论值）</div>
                  <div className="mt-1 text-2xl font-extrabold text-emerald-700">
                    {result.kgPerPiece != null ? (
                      <>
                        {result.kgPerPiece.toFixed(3)} <span className="text-base">kg/支</span>
                      </>
                    ) : (
                      <>
                        {result.kgPerMeter?.toFixed(3)} <span className="text-base">kg/m</span>
                      </>
                    )}
                  </div>
                  {result.kgPerPiece != null ? (
                    <div className="text-xs text-gray-500 mt-1">
                      米重：<span className="font-mono text-gray-700">{result.kgPerMeter?.toFixed(3)}</span> kg/m
                    </div>
                  ) : null}
                  {result.source === "pending" && result.note ? (
                    <div className="text-xs text-amber-700 mt-1">{result.note}</div>
                  ) : null}
                </div>

                <div className="text-right text-[11px] text-gray-400 leading-5">
                  <div>密度换算：7.85 g/cm³</div>
                  <div>用于选型/报价沟通</div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-gray-500">请输入完整参数后自动计算</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
