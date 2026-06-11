"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle, RefreshCw, Save, Trash2, Undo2, XCircle } from "lucide-react";

type DraftRow = {
  id: string;
  batchId: string;
  productType: string;
  productLabel: string;
  sourceName: string;
  sourceKey: string;
  spec: string;
  thickness: string;
  width: string;
  material: string;
  rawPrice: number | null;
  priceTax: number | null;
  priceNet: number | null;
  includeTax: boolean;
  discountRate: number | null;
  profitWithTax: number | null;
  profitWithoutTax: number | null;
  warehouseName: string;
  pack: string;
  remark: string;
  rowIndex: number | null;
  deleted: boolean;
  status: "valid" | "warning" | "deleted";
  issue: string;
  rawJson: Record<string, unknown>;
};

type BatchMeta = {
  batchId: string;
  source: string;
  productType: string;
  productLabel: string;
  sourceName: string;
  warehouseName: string;
  priceMode: string;
  includeTaxLabel: string;
  latitude: number | null;
  longitude: number | null;
  discountRate: number | null;
  profitWithTax: number | null;
  profitWithoutTax: number | null;
  createdAt: string;
  totalCount: number;
  validCount: number;
  warningCount: number;
  deletedCount: number;
};

function toInput(value: unknown) {
  return value == null ? "" : String(value);
}

function toNumOrNull(value: string) {
  const s = value.trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function steelRound(num: number): number {
  const integerPart = Math.floor(num);
  const unitDigit = integerPart % 10;
  const tenPart = Math.floor(integerPart / 10) * 10;
  return unitDigit < 3 ? tenPart : tenPart + 10;
}

function calcPreview(row: DraftRow) {
  const base = Number(row.rawPrice || 0);
  const discountRate = Number(row.discountRate ?? 0.08);
  const profitWithTax = Number(row.profitWithTax ?? 0);
  const profitWithoutTax = Number(row.profitWithoutTax ?? 0);

  if (row.includeTax) {
    return {
      priceTax: steelRound((base + profitWithTax) * 1.0033),
      priceNet: steelRound(base * (1 - discountRate) + profitWithoutTax),
    };
  }

  return {
    priceTax: steelRound((base + profitWithTax) / (1 - discountRate)),
    priceNet: steelRound(base + profitWithoutTax),
  };
}

export default function DetailPriceDraftReviewPage() {
  const params = useParams<{ batchId: string }>();
  const router = useRouter();
  const batchId = decodeURIComponent(String(params.batchId || ""));

  const [batch, setBatch] = useState<BatchMeta | null>(null);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<"all" | "warning" | "deleted">("all");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [bulkSource, setBulkSource] = useState("");
  const [bulkWarehouse, setBulkWarehouse] = useState("");
  const [bulkTaxMode, setBulkTaxMode] = useState<"keep" | "tax" | "net">("keep");

  async function loadDraft() {
    try {
      setLoading(true);
      setMsg(null);
      const res = await fetch(
        `/api/admin/detail-price-drafts?batchId=${encodeURIComponent(batchId)}`,
        {
          cache: "no-store",
        }
      );
      const data = await res.json();
      if (!data?.ok) throw new Error(data?.error || "读取失败");
      setBatch(data.batch);
      setRows(Array.isArray(data.rows) ? data.rows : []);
      setSelected({});
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "读取失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId]);

  const visibleRows = useMemo(() => {
    if (filter === "warning") return rows.filter((row) => row.status === "warning");
    if (filter === "deleted") return rows.filter((row) => row.deleted);
    return rows;
  }, [filter, rows]);

  const selectedIds = useMemo(() => Object.keys(selected).filter((id) => selected[id]), [selected]);

  function updateRow(id: string, patch: Partial<DraftRow>) {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function toggleVisible(checked: boolean) {
    const next = { ...selected };
    for (const row of visibleRows) {
      if (!row.deleted) next[row.id] = checked;
    }
    setSelected(next);
  }

  function applyBulkPatch() {
    if (selectedIds.length === 0) return;
    setRows((prev) =>
      prev.map((row) => {
        if (!selected[row.id]) return row;
        const patch: Partial<DraftRow> = {};
        if (bulkSource.trim()) patch.sourceName = bulkSource.trim();
        if (bulkWarehouse.trim()) patch.warehouseName = bulkWarehouse.trim();
        if (bulkTaxMode === "tax") patch.includeTax = true;
        if (bulkTaxMode === "net") patch.includeTax = false;
        return { ...row, ...patch };
      })
    );
  }

  async function saveDraft(showToast = true) {
    try {
      setSaving(true);
      setMsg(null);
      const res = await fetch("/api/admin/detail-price-drafts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId, rows }),
      });
      const data = await res.json();
      if (!data?.ok) throw new Error(data?.error || "保存失败");
      if (showToast) setMsg("草稿已保存");
      await loadDraft();
      return true;
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "保存失败");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function applyBatch() {
    if (!confirm("确认将当前批次同步到前台报价表吗？同厂家明细报价会被本批次覆盖。")) return;
    const saved = await saveDraft(false);
    if (!saved) return;
    try {
      setSaving(true);
      const res = await fetch("/api/admin/detail-price-drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId, action: "apply" }),
      });
      const data = await res.json();
      if (!data?.ok) throw new Error(data?.error || "入库失败");
      setMsg(`已入库 ${data.count || 0} 条明细报价`);
      await loadDraft();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "入库失败");
    } finally {
      setSaving(false);
    }
  }

  async function rejectBatch() {
    if (!confirm("确定驳回本批次吗？")) return;
    try {
      setSaving(true);
      const res = await fetch("/api/admin/detail-price-drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId, action: "reject" }),
      });
      const data = await res.json();
      if (!data?.ok) throw new Error(data?.error || "驳回失败");
      await loadDraft();
      setMsg("批次已驳回");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "驳回失败");
    } finally {
      setSaving(false);
    }
  }

  const statCards = batch
    ? [
        ["品类", batch.productLabel],
        ["厂家来源", batch.sourceName],
        ["仓库", batch.warehouseName || "可选"],
        [
          "仓库坐标",
          batch.latitude != null && batch.longitude != null
            ? `${batch.latitude}, ${batch.longitude}`
            : "可选",
        ],
        ["价格模式", batch.priceMode],
        ["含税状态", batch.includeTaxLabel],
        ["下浮点", batch.discountRate == null ? "未设置" : String(batch.discountRate)],
        ["利润", `要票 ${batch.profitWithTax ?? 0} / 不要票 ${batch.profitWithoutTax ?? 0}`],
        ["批次号", batch.batchId.slice(0, 8)],
        ["上传时间", batch.createdAt.slice(0, 16).replace("T", " ")],
        [
          "行数统计",
          `总 ${batch.totalCount} / 有效 ${batch.validCount} / 异常 ${batch.warningCount}`,
        ],
      ]
    : [];

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-4">
      <div className="mx-auto max-w-7xl">
        <div className="mb-4 flex flex-col gap-3 rounded-xl border bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/admin/prices?tab=upload")}
              className="rounded-lg border px-3 py-2 text-xs text-gray-600 hover:bg-gray-50"
            >
              <ArrowLeft className="mr-1 inline h-3.5 w-3.5" />
              返回上传
            </button>
            <div>
              <h1 className="text-base font-bold text-gray-900">厂家明细价目表审核</h1>
              <p className="text-xs text-gray-500">
                厂家上传的是已算好的规格价格，本页只做解析、校验、审核和入库。
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadDraft}
              disabled={loading || saving}
              className="rounded-lg border px-3 py-2 text-xs text-gray-600 hover:bg-gray-50"
            >
              <RefreshCw className={`mr-1 inline h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              重新解析
            </button>
            <button
              type="button"
              onClick={() => saveDraft()}
              disabled={saving}
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100"
            >
              <Save className="mr-1 inline h-3.5 w-3.5" />
              保存草稿
            </button>
            <button
              type="button"
              onClick={rejectBatch}
              disabled={saving}
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <XCircle className="mr-1 inline h-3.5 w-3.5" />
              驳回本批次
            </button>
            <button
              type="button"
              onClick={applyBatch}
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle className="mr-1 inline h-3.5 w-3.5" />
              确认入库
            </button>
          </div>
        </div>

        {msg && (
          <div className="mb-4 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-700">
            {msg}
          </div>
        )}

        <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4">
          {statCards.map(([label, value]) => (
            <div key={label} className="rounded-lg border bg-white px-3 py-2">
              <div className="text-[10px] text-gray-400">{label}</div>
              <div className="mt-1 truncate text-xs font-semibold text-gray-800">{value}</div>
            </div>
          ))}
        </div>

        <div className="mb-4 rounded-xl border bg-white p-3 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {[
                ["all", "全部"],
                ["warning", "只看异常"],
                ["deleted", "只看删除"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key as typeof filter)}
                  className={`rounded-md px-3 py-1.5 text-xs ${
                    filter === key ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
              <input
                value={bulkSource}
                onChange={(e) => setBulkSource(e.target.value)}
                className="h-8 rounded-md border px-2 text-xs"
                placeholder="批量改厂家"
              />
              <input
                value={bulkWarehouse}
                onChange={(e) => setBulkWarehouse(e.target.value)}
                className="h-8 rounded-md border px-2 text-xs"
                placeholder="批量改仓库"
              />
              <select
                value={bulkTaxMode}
                onChange={(e) => setBulkTaxMode(e.target.value as typeof bulkTaxMode)}
                className="h-8 rounded-md border px-2 text-xs"
              >
                <option value="keep">保持价格</option>
                <option value="tax">原始价已含税</option>
                <option value="net">原始价未含税</option>
              </select>
              <button
                type="button"
                onClick={applyBulkPatch}
                className="h-8 rounded-md bg-gray-800 px-3 text-xs font-medium text-white"
              >
                应用到已选 {selectedIds.length ? `(${selectedIds.length})` : ""}
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="max-h-[calc(100vh-330px)] overflow-auto">
            <table className="min-w-[1180px] w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-gray-50 text-gray-500">
                <tr>
                  <th className="w-10 px-2 py-2">
                    <input
                      type="checkbox"
                      onChange={(e) => toggleVisible(e.target.checked)}
                      checked={
                        visibleRows.length > 0 && visibleRows.every((row) => selected[row.id])
                      }
                    />
                  </th>
                  {[
                    "规格",
                    "厚度",
                    "宽度",
                    "材质",
                    "原始价",
                    "计算含税价",
                    "计算不含税价",
                    "仓库",
                    "来源厂家",
                    "状态",
                    "异常原因",
                    "原始行号",
                    "操作",
                  ].map((label) => (
                    <th key={label} className="px-2 py-2 font-medium">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleRows.map((row) => {
                  const preview = calcPreview(row);
                  return (
                    <tr key={row.id} className={row.deleted ? "bg-gray-50 text-gray-400" : ""}>
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          disabled={row.deleted}
                          checked={!!selected[row.id]}
                          onChange={(e) =>
                            setSelected((prev) => ({ ...prev, [row.id]: e.target.checked }))
                          }
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={row.spec}
                          onChange={(e) => updateRow(row.id, { spec: e.target.value })}
                          className="h-8 w-28 rounded border px-2"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={row.thickness}
                          onChange={(e) => updateRow(row.id, { thickness: e.target.value })}
                          className="h-8 w-20 rounded border px-2"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={row.width}
                          onChange={(e) => updateRow(row.id, { width: e.target.value })}
                          className="h-8 w-20 rounded border px-2"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={row.material}
                          onChange={(e) => updateRow(row.id, { material: e.target.value })}
                          className="h-8 w-20 rounded border px-2"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={toInput(row.rawPrice)}
                          onChange={(e) =>
                            updateRow(row.id, { rawPrice: toNumOrNull(e.target.value) })
                          }
                          className="h-8 w-24 rounded border px-2"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <span className="font-medium text-gray-800">{preview.priceTax || "-"}</span>
                      </td>
                      <td className="px-2 py-2">
                        <span className="font-medium text-gray-800">{preview.priceNet || "-"}</span>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={row.warehouseName}
                          onChange={(e) => updateRow(row.id, { warehouseName: e.target.value })}
                          className="h-8 w-28 rounded border px-2"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={row.sourceName}
                          onChange={(e) => updateRow(row.id, { sourceName: e.target.value })}
                          className="h-8 w-24 rounded border px-2"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] ${
                            row.deleted
                              ? "bg-gray-100 text-gray-500"
                              : row.status === "valid"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {row.deleted ? "已删除" : row.status === "valid" ? "有效" : "异常"}
                        </span>
                      </td>
                      <td className="max-w-[220px] px-2 py-2 text-amber-700">
                        <span className="line-clamp-2">{row.issue || "-"}</span>
                      </td>
                      <td className="px-2 py-2 text-gray-500">{row.rowIndex || "-"}</td>
                      <td className="px-2 py-2">
                        {row.deleted ? (
                          <button
                            type="button"
                            onClick={() => updateRow(row.id, { deleted: false })}
                            className="rounded p-1 text-blue-600 hover:bg-blue-50"
                            title="恢复"
                          >
                            <Undo2 className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateRow(row.id, { deleted: true })}
                            className="rounded p-1 text-red-600 hover:bg-red-50"
                            title="删除"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
