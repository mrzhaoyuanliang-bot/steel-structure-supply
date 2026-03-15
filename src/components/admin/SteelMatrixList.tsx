"use client";

import React, { useState, useEffect, forwardRef, useImperativeHandle, useCallback } from "react";
import { Edit, Trash2, RefreshCw } from "lucide-react";

// 定义型钢名称映射
const STEEL_NAME_MAP: Record<string, string> = {
  angle_steel: "角钢",
  channel_steel: "槽钢",
  u_steel: "槽钢",
  i_beam: "工字钢",
  i_beam_gi: "镀锌工字钢",
  h_beam: "H型钢",
  h_steel: "H型钢",
  flat_bar: "扁钢",
  flat_hot_steel: "热轧扁钢",
  flat_gi_steel: "镀锌扁钢",
  round_steel: "圆钢",
  round_gi_steel: "镀锌圆钢",
  gi_angle: "镀锌角钢",
  angle_steel_gi: "镀锌角钢",
  gi_channel: "镀锌槽钢",
  u_steel_gi: "镀锌槽钢",
};

interface SavedConfigItem {
  id: string;
  mode?: "saved" | "draft";
  batchId?: string | null;
  rowCount?: number | null;
  productType: string;
  factory: string;
  warehouseName?: string | null;
  discountRate?: number | null;
  profitWithTax?: number | null;
  updatedAt: string;
}

interface Props {
  onLoad: (data: unknown) => void;
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

const SteelMatrixList = forwardRef((props: Props, ref) => {
  const [savedList, setSavedList] = useState<SavedConfigItem[]>([]);
  const [listLoading, setListLoading] = useState(false);

  const fetchSavedList = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await fetch(`/api/admin/steel-profile?t=${Date.now()}`);
      const data = await res.json();
      if (data.ok) {
        setSavedList(data.list || []);
      }
    } catch (error) {
      console.error(error);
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

  const handleEditClick = async (item: SavedConfigItem) => {
    try {
      const url =
        item.mode === "draft" && item.batchId
          ? `/api/admin/steel-profile?batchId=${encodeURIComponent(item.batchId)}`
          : `/api/admin/steel-profile?profileType=${encodeURIComponent(item.productType)}&factory=${encodeURIComponent(item.factory)}`;
      const res = await fetch(url);
      const result = await res.json();
      if (result.ok) {
        // 把数据传给父组件回填
        props.onLoad({ ...result, productType: item.productType, factory: item.factory });
      }
    } catch {
      alert("加载失败");
    }
  };

  const handleDeleteClick = async (item: SavedConfigItem) => {
    const profileLabel = STEEL_NAME_MAP[item.productType] || item.productType;
    const prompt =
      item.mode === "draft"
        ? `确定删除待审核草稿【${item.factory}】的【${profileLabel}】吗？`
        : `确定删除【${item.factory}】的【${profileLabel}】配置吗？`;
    if (!confirm(prompt))
      return;
    try {
      const url =
        item.mode === "draft" && item.batchId
          ? `/api/admin/steel-profile?batchId=${encodeURIComponent(item.batchId)}`
          : `/api/admin/steel-profile?profileType=${encodeURIComponent(item.productType)}&factory=${encodeURIComponent(item.factory)}`;
      await fetch(url, { method: "DELETE" });
      fetchSavedList();
    } catch {
      alert("删除失败");
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 mt-6">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-lg font-bold text-gray-800">已配置型钢列表</h3>
        <button
          onClick={fetchSavedList}
          disabled={listLoading}
          className="text-sm text-blue-500 hover:text-blue-700 hover:underline flex items-center gap-1 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${listLoading ? "animate-spin" : ""}`} />
          {listLoading ? "加载中..." : "刷新列表"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {savedList.map((item) => (
          <div
            key={item.id}
            className="group border border-gray-200 rounded-lg p-5 hover:shadow-md transition-all bg-white flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="font-bold text-lg text-gray-800">
                  {STEEL_NAME_MAP[item.productType] || item.productType}
                </span>
                <span className="bg-blue-50 text-blue-700 text-xs px-2.5 py-1 rounded-full border border-blue-100">
                  {item.factory}
                </span>
                {item.mode === "draft" && (
                  <span className="bg-orange-50 text-orange-700 text-xs px-2.5 py-1 rounded-full border border-orange-100">
                    待审核草稿{item.rowCount ? ` · ${item.rowCount}行` : ""}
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
                上次更新: <span suppressHydrationWarning>{formatDate(item.updatedAt)}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 opacity-90">
              <button
                onClick={() => handleEditClick(item)}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 border border-blue-100 rounded-lg hover:bg-blue-100 hover:border-blue-200 transition-all active:scale-95"
              >
                <Edit className="w-4 h-4" />
                <span className="text-sm">编辑</span>
              </button>
              <button
                onClick={() => handleDeleteClick(item)}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-white text-gray-400 border border-gray-200 rounded-lg hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition-all active:scale-95"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {savedList.length === 0 && (
          <div className="text-center text-gray-400 text-sm">暂无数据</div>
        )}
      </div>
    </div>
  );
});

SteelMatrixList.displayName = "SteelMatrixList";
export default SteelMatrixList;
