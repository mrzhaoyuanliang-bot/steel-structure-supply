// src/app/(site)/weights/[slug]/WeightCalculatorClient.tsx
"use client";

import { useEffect, useMemo, useState } from "react";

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

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
function round2(n: number) {
  return Math.round(n * 100) / 100;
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
  const type = String(configJson?.type || "").trim();
  const isSection = type === "section_table";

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
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  // 默认长度（如果 config 给了）
  useEffect(() => {
    const d = toNum(configJson?.defaults?.L_m, 0);
    if (d > 0) setL(String(d));
    else setL("6");
  }, [slug, configJson]);

  const result = useMemo(() => {
    if (!type) return null;

    if (type === "strip") {
      const w = toNum(W, 0);
      const t = toNum(T, 0);
      if (w <= 0 || t <= 0) return null;
      const kgPerM = w * t * 0.00785;
      return { unit: "kg/m", kgPerM: round3(kgPerM) };
    }

    if (type === "round_pipe") {
      const d = toNum(D, 0);
      const t = toNum(T, 0);
      const l = toNum(L, 6);
      if (d <= 0 || t <= 0 || l <= 0) return null;
      const kgPerM = 0.02466 * (d - t) * t;
      const kgPerPiece = kgPerM * l;
      return { unit: `kg/支（${l}m）`, kgPerM: round3(kgPerM), kgPerPiece: round2(kgPerPiece) };
    }

    if (type === "square_tube") {
      const a = toNum(A, 0);
      const t = toNum(T, 0);
      const l = toNum(L, 6);
      if (a <= 0 || t <= 0 || l <= 0 || a <= t) return null;
      const area = 4 * t * (a - t); // mm2
      const kgPerM = area * 0.00785;
      const kgPerPiece = kgPerM * l;
      return { unit: `kg/支（${l}m）`, kgPerM: round3(kgPerM), kgPerPiece: round2(kgPerPiece) };
    }

    if (type === "rect_tube") {
      const a = toNum(A, 0);
      const b = toNum(B, 0);
      const t = toNum(T, 0);
      const l = toNum(L, 6);
      if (a <= 0 || b <= 0 || t <= 0 || l <= 0) return null;
      if (a <= 2 * t || b <= 2 * t) return null;
      const area = 2 * t * (a + b - 2 * t); // mm2
      const kgPerM = area * 0.00785;
      const kgPerPiece = kgPerM * l;
      return { unit: `kg/支（${l}m）`, kgPerM: round3(kgPerM), kgPerPiece: round2(kgPerPiece) };
    }

    if (type === "cz_purlin") {
      const sw = toNum(stripWidth, 0);
      const t = toNum(T, 0);
      if (sw <= 0 || t <= 0) return null;
      const kgPerM = sw * t * 0.00785;
      return { unit: "kg/m", kgPerM: round3(kgPerM) };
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
        const resp = await fetch(
          `/api/public/weights/section-lookup?q=${encodeURIComponent(keyword)}`,
          { cache: "no-store" }
        );
        const data = await resp.json();
        setRows(Array.isArray(data?.rows) ? data.rows : []);
      } catch {
        setRows([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(t);
  }, [q, isSection]);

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
                          {r.kind === "angle"
                            ? "角钢"
                            : r.kind === "channel"
                              ? "槽钢"
                              : r.kind === "i"
                                ? "工字钢"
                                : "H型钢"}
                        </span>
                      </div>
                      {r.alias ? (
                        <div className="text-[11px] text-gray-400 mt-0.5 truncate">
                          别名：{String(r.alias)}
                        </div>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-extrabold text-emerald-700">
                        {Number(r.kgPerM).toFixed(3)} kg/m
                      </div>
                      <div className="text-[11px] text-gray-400">理论米重</div>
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
                    {"kgPerPiece" in result ? (
                      <>
                        {result.kgPerPiece} <span className="text-base">kg/支</span>
                      </>
                    ) : (
                      <>
                        {result.kgPerM} <span className="text-base">kg/m</span>
                      </>
                    )}
                  </div>
                  {"kgPerPiece" in result ? (
                    <div className="text-xs text-gray-500 mt-1">
                      米重：<span className="font-mono text-gray-700">{result.kgPerM}</span> kg/m
                    </div>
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
