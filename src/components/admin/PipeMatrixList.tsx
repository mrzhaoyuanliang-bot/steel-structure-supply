// src/components/admin/PipeMatrixList.tsx
"use client";

import React, { useState, useEffect, forwardRef, useImperativeHandle, useCallback } from "react";
import { Edit, Trash2, RefreshCw, History, X, Eye, EyeOff } from "lucide-react";
import { formatDateTimeInShanghai } from "@/lib/date";
import { resolveProductLabel } from "@/lib/productCatalog";

// 格式化时间，避免 hydration 错误 (也可以用 dayjs)
const formatDate = (dateStr: string) => {
  if (!dateStr) return "-";
  const formatted = formatDateTimeInShanghai(dateStr);
  return formatted === "—" ? "-" : String(formatted).slice(0, 16);
};

interface SavedConfigItem {
  id: string;
  mode?: "saved" | "draft";
  batchId?: string | null;
  rowCount?: number | null;
  productType: string;
  factory: string;
  sourceName?: string | null;
  warehouseName: string | null;
  discountRate: number | null;
  profitWithTax: number | null;
  isPublished?: boolean;
  updatedAt: string;
}

interface SnapshotHistoryItem {
  id: number;
  productType: string;
  factory: string;
  sourceName?: string | null;
  warehouseName: string | null;
  createdAt: string;
  rowCount: number;
  isLatest: boolean;
}

interface Props {
  onLoad: (data: unknown) => void;
}

const PipeMatrixList = forwardRef((props: Props, ref) => {
  const [savedList, setSavedList] = useState<SavedConfigItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false); // 列表自身的加载状态
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyList, setHistoryList] = useState<SnapshotHistoryItem[]>([]);
  const [historyTarget, setHistoryTarget] = useState<SavedConfigItem | null>(null);

  // ⭐ 使用 useCallback 避免 useEffect 依赖警告
  const fetchSavedList = useCallback(async () => {
    setListLoading(true);
    try {
      // 增加时间戳防止 IE/Edge 缓存
      const res = await fetch(`/api/admin/pipe-matrix?t=${Date.now()}`);
      const data = await res.json();
      if (data.ok) {
        setSavedList(data.list || []);
      }
    } catch (error) {
      console.error("加载列表失败", error);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSavedList();
  }, [fetchSavedList]);

  useImperativeHandle(ref, () => ({
    refreshList: () => fetchSavedList(),
  }));

  // 点击编辑
  const handleEditClick = async (item: SavedConfigItem) => {
    setLoading(true);
    try {
      const url =
        item.mode === "draft" && item.batchId
          ? `/api/admin/pipe-matrix?batchId=${encodeURIComponent(item.batchId)}`
          : `/api/admin/pipe-matrix?productType=${encodeURIComponent(item.productType)}&factory=${encodeURIComponent(item.factory)}`;
      const res = await fetch(url);
      const result = await res.json();

      if (result.ok && result.data) {
        props.onLoad(result.data);
        // 可以加个 toast 提示 "数据已加载到上方表单"
      } else {
        alert("读取详情失败: " + (result.error || "未知错误"));
      }
    } catch (error) {
      console.error(error);
      alert("网络请求失败");
    } finally {
      setLoading(false);
    }
  };

  // 点击删除
  const handleDeleteClick = async (item: SavedConfigItem) => {
    const cnName = resolveProductLabel(item.productType);
    const prompt =
      item.mode === "draft"
        ? `确定要删除草稿批次【${item.factory} / ${cnName}】吗？\n此操作不可恢复。`
        : `确定要删除【${item.factory}】的【${cnName}】配置吗？\n此操作不可恢复。`;
    if (!confirm(prompt)) {
      return;
    }

    try {
      const url =
        item.mode === "draft" && item.batchId
          ? `/api/admin/pipe-matrix?batchId=${encodeURIComponent(item.batchId)}`
          : `/api/admin/pipe-matrix?productType=${encodeURIComponent(item.productType)}&factory=${encodeURIComponent(item.factory)}`;
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json();
      if (data.ok) {
        fetchSavedList();
      } else {
        alert("删除失败: " + data.error);
      }
    } catch {
      alert("服务器错误");
    }
  };

  const handleTogglePublishClick = async (item: SavedConfigItem) => {
    const nextPublished = item.isPublished === false;
    const actionText = nextPublished ? "上架" : "下架";
    const cnName = resolveProductLabel(item.productType);
    if (
      !confirm(
        `确定要${actionText}【${item.factory}】的【${cnName}】价格表吗？\n${nextPublished ? "上架后前台将重新展示该报价。" : "下架后前台将不再展示该报价，但后台配置和历史快照会保留。"}`
      )
    ) {
      return;
    }

    try {
      const res = await fetch("/api/admin/pipe-matrix", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productType: item.productType,
          factory: item.factory,
          isPublished: nextPublished,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        fetchSavedList();
      } else {
        alert(`${actionText}失败: ${data.error || "未知错误"}`);
      }
    } catch {
      alert(`${actionText}失败`);
    }
  };

  const openHistory = async (item: SavedConfigItem) => {
    setHistoryTarget(item);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryList([]);
    try {
      const url = `/api/admin/pipe-matrix?history=1&productType=${encodeURIComponent(item.productType)}&factory=${encodeURIComponent(item.factory)}`;
      const res = await fetch(url);
      const result = await res.json();
      if (result.ok) {
        setHistoryList(Array.isArray(result.list) ? result.list : []);
      } else {
        alert("读取历史快照失败: " + (result.error || "未知错误"));
      }
    } catch (error) {
      console.error(error);
      alert("读取历史快照失败");
    } finally {
      setHistoryLoading(false);
    }
  };

  const loadHistorySnapshot = async (snapshotId: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/pipe-matrix?snapshotId=${snapshotId}`);
      const result = await res.json();
      if (result.ok && result.data) {
        props.onLoad(result.data);
        setHistoryOpen(false);
      } else {
        alert("读取历史版本失败: " + (result.error || "未知错误"));
      }
    } catch (error) {
      console.error(error);
      alert("读取历史版本失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mt-6 relative">
      {/* 全局 Loading 遮罩 (当点击加载详情时显示) */}
      {loading && (
        <div className="absolute inset-0 bg-white/60 z-10 flex items-center justify-center rounded-xl cursor-wait">
          <div className="flex items-center gap-2 text-blue-600 font-medium">
            <span className="animate-spin text-xl">⏳</span>
            正在读取配置...
          </div>
        </div>
      )}

      <div className="flex justify-between items-center mb-6">
        <h3 className="text-lg font-bold text-gray-800">已配置厂家列表</h3>
        <button
          onClick={fetchSavedList}
          disabled={listLoading}
          className="text-sm text-blue-500 hover:text-blue-700 hover:underline flex items-center gap-1 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${listLoading ? "animate-spin" : ""}`} />
          {listLoading ? "加载中..." : "刷新列表"}
        </button>
      </div>

      {savedList.length === 0 && !listLoading ? (
        <div className="text-center text-gray-400 py-10 bg-gray-50 rounded-lg border border-dashed border-gray-200">
          暂无历史配置，请在上方保存一条。
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {savedList.map((item) => (
            <div
              key={item.id}
              className={`group border rounded-lg p-5 hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                item.isPublished === false
                  ? "border-gray-200 bg-gray-50 opacity-80"
                  : "border-gray-200 bg-white"
              }`}
            >
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <span className="font-bold text-lg text-gray-800">
                    {resolveProductLabel(item.productType)}
                  </span>
                  <span className="bg-blue-50 text-blue-700 text-xs px-2.5 py-1 rounded-full border border-blue-100">
                    {item.factory}
                  </span>
                  {item.sourceName && item.sourceName !== item.factory && (
                    <span className="bg-slate-50 text-slate-600 text-xs px-2.5 py-1 rounded-full border border-slate-200">
                      来源：{item.sourceName}
                    </span>
                  )}
                  {item.mode === "draft" && (
                    <span className="bg-orange-50 text-orange-700 text-xs px-2.5 py-1 rounded-full border border-orange-100">
                      待审核草稿{item.rowCount ? ` · ${item.rowCount}行` : ""}
                    </span>
                  )}
                  {item.mode !== "draft" && item.isPublished === false && (
                    <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full border border-gray-200">
                      已下架
                    </span>
                  )}
                </div>
                <div className="text-sm text-gray-500 flex flex-wrap gap-x-6 gap-y-1">
                  {item.mode !== "draft" && (
                    <span>
                      税点: <b className="text-gray-700">{item.discountRate ?? "-"}</b>
                    </span>
                  )}
                  {item.mode !== "draft" && (
                    <span>
                      含税利润: <b className="text-gray-700">{item.profitWithTax ?? "-"}</b>
                    </span>
                  )}
                  <span>仓库: {item.warehouseName || "未设置"}</span>
                </div>
                <div className="text-xs text-gray-400 mt-2">
                  {/* ⭐ 修复：使用 suppressHydrationWarning 避免 Next.js 报错 */}
                  上次更新: <span suppressHydrationWarning>{formatDate(item.updatedAt)}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 opacity-90">
                {item.mode !== "draft" && (
                  <button
                    onClick={() => openHistory(item)}
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-white text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 hover:border-gray-300 transition-all active:scale-95"
                    title="查看历史快照"
                  >
                    <History className="w-4 h-4" />
                    <span className="text-sm">历史快照</span>
                  </button>
                )}

                {item.mode !== "draft" && (
                  <button
                    onClick={() => handleTogglePublishClick(item)}
                    className={`flex items-center justify-center gap-2 px-4 py-2 border rounded-lg transition-all active:scale-95 ${
                      item.isPublished === false
                        ? "bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-100"
                        : "bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-100"
                    }`}
                    title={item.isPublished === false ? "上架价格表" : "下架价格表"}
                  >
                    {item.isPublished === false ? (
                      <Eye className="w-4 h-4" />
                    ) : (
                      <EyeOff className="w-4 h-4" />
                    )}
                    <span className="text-sm">
                      {item.isPublished === false ? "上架" : "下架"}
                    </span>
                  </button>
                )}

                <button
                  onClick={() => handleEditClick(item)}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 border border-blue-100 rounded-lg hover:bg-blue-100 hover:border-blue-200 transition-all active:scale-95"
                  title="加载详情"
                >
                  <Edit className="w-4 h-4" />
                  <span className="text-sm">编辑</span>
                </button>

                <button
                  onClick={() => handleDeleteClick(item)}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-white text-gray-400 border border-gray-200 rounded-lg hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition-all active:scale-95"
                  title="删除"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div>
                <h4 className="text-lg font-bold text-gray-800">历史快照</h4>
                <p className="mt-1 text-sm text-gray-500">
                  {historyTarget
                    ? `${resolveProductLabel(historyTarget.productType)} · ${historyTarget.factory}${historyTarget.sourceName && historyTarget.sourceName !== historyTarget.factory ? ` · 来源 ${historyTarget.sourceName}` : ""}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition"
                aria-label="关闭历史快照"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto px-6 py-5">
              {historyLoading ? (
                <div className="py-16 text-center text-gray-500">正在加载历史快照...</div>
              ) : historyList.length === 0 ? (
                <div className="py-16 text-center text-gray-400">暂无历史快照</div>
              ) : (
                <div className="space-y-3">
                  {historyList.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-gray-200 bg-gray-50/60 px-4 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-gray-800">
                            版本 #{item.id}
                          </span>
                          {item.isLatest && (
                            <span className="rounded-full border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
                              当前生效
                            </span>
                          )}
                        </div>
                        <div className="mt-2 text-sm text-gray-500 flex flex-wrap gap-x-6 gap-y-1">
                          <span>时间: {formatDate(item.createdAt)}</span>
                          <span>来源: {item.sourceName || "未标记来源"}</span>
                          <span>仓库: {item.warehouseName || "未设置"}</span>
                          <span>行数: {item.rowCount || 0}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => loadHistorySnapshot(item.id)}
                        className="inline-flex items-center justify-center rounded-lg border border-blue-100 bg-blue-50 px-4 py-2 text-sm text-blue-600 hover:bg-blue-100 transition"
                      >
                        加载此版本
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

PipeMatrixList.displayName = "PipeMatrixList";
export default PipeMatrixList;
