"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, X, Plus, Loader2 } from "lucide-react";

// ⭐ 建议：引入全局统一的产品配置，避免硬编码
const PIPE_TYPES = {
  square_rect_pipe: "方矩管",
  galvanized_square_rect_pipe: "镀锌方矩管",
  round_pipe: "焊管",
  gi_round_pipe: "镀锌管",
} as const;

type PipeTypeKey = keyof typeof PIPE_TYPES;

type WeightRow = {
  id: number;
  productType: string;
  side: number;
  thickness: number;
  weightPerMeter: number;
  updatedAt: string;
};

export default function PipeWeightMatrixCard() {
  const [productType, setProductType] = useState<PipeTypeKey>("square_rect_pipe");
  const [rows, setRows] = useState<WeightRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  // 使用 Set 记录正在删除的 ID，防止重复点击
  const [deletingIds, setDeletingIds] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState<string | null>(null);

  // 表单状态
  const [side, setSide] = useState<string>("");
  const [thickness, setThickness] = useState<string>("");
  const [weightPerMeter, setWeightPerMeter] = useState<string>("");

  // Ref 用于自动聚焦
  const sideInputRef = useRef<HTMLInputElement>(null);

  // ⭐ 优化：前端排序 (规格从小到大 -> 厚度从小到大)
  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      if (a.side !== b.side) return a.side - b.side;
      return a.thickness - b.thickness;
    });
  }, [rows]);

  const fetchRows = useCallback(
    async (pt: PipeTypeKey = productType) => {
      try {
        setLoading(true);
        setMessage(null);
        // 加时间戳防缓存
        const res = await fetch(`/api/admin/pipe-weight-matrix?productType=${pt}&t=${Date.now()}`);
        const data = await res.json();
        if (!data.ok) {
          setMessage("❌ 读取支重矩阵失败");
          return;
        }
        setRows(data.items || []);
      } catch (e) {
        console.error(e);
        setMessage("❌ 网络错误");
      } finally {
        setLoading(false);
      }
    },
    [productType]
  );

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  // 处理回车键
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleAdd();
    }
  };

  async function handleAdd() {
    const s = parseFloat(side);
    const t = parseFloat(thickness);
    const w = parseFloat(weightPerMeter);

    // ⭐ 更严格的校验
    if (!s || !t || !w || s <= 0 || t <= 0 || w <= 0) {
      setMessage("⚠️ 请输入有效的正数数值");
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const res = await fetch("/api/admin/pipe-weight-matrix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productType,
          side: s,
          thickness: t,
          weightPerMeter: w,
        }),
      });

      const data = await res.json();
      if (!data.ok) {
        setMessage(`❌ 保存失败：${data.error || "服务器错误"}`);
        return;
      }

      // 成功后清空并聚焦
      setSide("");
      setThickness("");
      setWeightPerMeter("");
      sideInputRef.current?.focus();
      fetchRows();
    } catch (e) {
      console.error(e);
      setMessage("❌ 保存失败（网络错误）");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("确定要删除这条支重数据吗？")) return;

    // 标记该 ID 正在删除
    setDeletingIds((prev) => new Set(prev).add(id));

    try {
      const res = await fetch(`/api/admin/pipe-weight-matrix?id=${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!data.ok) {
        alert(`删除失败：${data.error}`);
        return;
      }
      setRows((prev) => prev.filter((r) => r.id !== id));
    } catch (e) {
      console.error(e);
      alert("网络错误，删除失败");
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <div className="border rounded-xl bg-white shadow-sm p-5 space-y-5 h-full flex flex-col">
      <div className="flex justify-between items-center flex-shrink-0">
        <div>
          <h3 className="text-base font-bold text-gray-800">管类支重表</h3>
          <p className="text-xs text-gray-400 mt-0.5">用于 AI 自动计算单支价格 (基价×支重)</p>
        </div>
        <button
          onClick={() => fetchRows()}
          className="flex items-center gap-1.5 text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded hover:bg-blue-100 transition"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          刷新
        </button>
      </div>

      {/* 顶部：品类选择 */}
      <div className="flex flex-col max-w-xs flex-shrink-0">
        <label className="text-xs font-medium text-gray-700 mb-1.5">选择品类</label>
        <select
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
          value={productType}
          onChange={(e) => setProductType(e.target.value as PipeTypeKey)}
        >
          {Object.entries(PIPE_TYPES).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* 新增行表单 */}
      <div className="bg-gray-50 p-3 rounded-lg border border-gray-100 flex-shrink-0">
        <div className="grid grid-cols-4 gap-3 items-end">
          <div className="flex flex-col">
            <label className="text-xs text-gray-500 mb-1">边长/外径</label>
            <input
              ref={sideInputRef}
              type="number"
              className="border rounded-md px-2 py-1.5 text-sm w-full"
              placeholder="mm"
              value={side}
              onChange={(e) => setSide(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>
          <div className="flex flex-col">
            <label className="text-xs text-gray-500 mb-1">厚度</label>
            <input
              type="number"
              className="border rounded-md px-2 py-1.5 text-sm w-full"
              placeholder="mm"
              value={thickness}
              onChange={(e) => setThickness(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>
          <div className="flex flex-col">
            <label className="text-xs text-gray-500 mb-1">支重</label>
            <input
              type="number"
              className="border rounded-md px-2 py-1.5 text-sm w-full"
              placeholder="kg/m"
              value={weightPerMeter}
              onChange={(e) => setWeightPerMeter(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>
          <div className="flex items-center">
            <button
              onClick={handleAdd}
              disabled={saving}
              className={`w-full flex justify-center items-center gap-1 px-3 py-1.5 rounded-md text-sm text-white transition-all shadow-sm ${
                saving
                  ? "bg-emerald-400 cursor-not-allowed"
                  : "bg-emerald-600 hover:bg-emerald-700 active:scale-95"
              }`}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {saving ? "..." : "新增"}
            </button>
          </div>
        </div>
        {message && <p className="text-xs text-red-500 mt-2 pl-1 animate-pulse">{message}</p>}
      </div>

      {/* 列表 - 增加 max-height 和滚动条 */}
      <div className="border rounded-lg overflow-hidden flex-grow flex flex-col min-h-[200px]">
        <div className="overflow-y-auto max-h-[400px]">
          {" "}
          {/* ⭐ 限制高度 */}
          <table className="min-w-full text-xs text-left">
            <thead className="bg-gray-100 text-gray-600 sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="px-3 py-2.5 font-medium">规格 (mm)</th>
                <th className="px-3 py-2.5 font-medium">厚度 (mm)</th>
                <th className="px-3 py-2.5 font-medium">支重 (kg/m)</th>
                <th className="px-3 py-2.5 font-medium text-center w-16">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center text-gray-400 py-10">
                    {loading ? "加载中..." : "暂无数据，请在上方添加"}
                  </td>
                </tr>
              ) : (
                sortedRows.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-3 py-2 text-gray-800 font-medium">{r.side}</td>
                    <td className="px-3 py-2 text-gray-600">{r.thickness}</td>
                    <td className="px-3 py-2 text-blue-600 font-mono">{r.weightPerMeter}</td>
                    <td className="px-3 py-2 text-center">
                      <button
                        onClick={() => handleDelete(r.id)}
                        disabled={deletingIds.has(r.id)}
                        className={`p-1.5 rounded transition-colors ${
                          deletingIds.has(r.id)
                            ? "text-gray-300 cursor-wait"
                            : "text-gray-400 hover:text-red-600 hover:bg-red-50"
                        }`}
                        title="删除"
                      >
                        {deletingIds.has(r.id) ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <X className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
