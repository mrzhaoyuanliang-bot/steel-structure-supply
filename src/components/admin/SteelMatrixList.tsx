"use client";

import React, { useState, useEffect, forwardRef, useImperativeHandle } from "react";
import { Edit, Trash2 } from "lucide-react";

// 定义型钢名称映射
const STEEL_NAME_MAP: Record<string, string> = {
  angle_steel: "角钢",
  channel_steel: "槽钢",
  u_steel: "槽钢",
  i_beam: "工字钢",
  h_beam: "H型钢",
  h_steel: "H型钢",
  flat_bar: "扁钢",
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
  updatedAt: string;
}

interface Props {
  onLoad: (data: unknown) => void;
}

const SteelMatrixList = forwardRef((props: Props, ref) => {
  const [savedList, setSavedList] = useState<SavedConfigItem[]>([]);

  useEffect(() => {
    fetchSavedList();
  }, []);

  useImperativeHandle(ref, () => ({
    refreshList: () => fetchSavedList(),
  }));

  const fetchSavedList = async () => {
    try {
      // 不传 factory，只传 profileType (可选) 或者都不传，后端逻辑需支持返回列表
      // 这里假设后端 GET 如果没有 factory 就返回列表
      const res = await fetch("/api/admin/steel-profile");
      const data = await res.json();
      if (data.ok) {
        // 后端已按型钢类型返回，这里不过滤，避免新类型被前端硬编码误伤
        setSavedList(data.list || []);
      }
    } catch (error) {
      console.error(error);
    }
  };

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
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-bold text-gray-800">已配置型钢列表</h3>
        <button onClick={fetchSavedList} className="text-sm text-blue-500 hover:underline">
          刷新
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {savedList.map((item) => (
          <div
            key={item.id}
            className="flex justify-between items-center p-4 border rounded-lg hover:shadow-sm bg-gray-50"
          >
            <div>
              <span className="font-bold text-gray-800 mr-2">
                {STEEL_NAME_MAP[item.productType] || item.productType}
              </span>
              <span className="bg-blue-100 text-blue-700 text-xs px-2 py-1 rounded">
                {item.factory}
              </span>
              {item.mode === "draft" && (
                <span className="ml-2 bg-orange-100 text-orange-700 text-xs px-2 py-1 rounded">
                  待审核草稿{item.rowCount ? ` · ${item.rowCount}行` : ""}
                </span>
              )}
              <div className="text-xs text-gray-400 mt-1">
                更新时间: {new Date(item.updatedAt).toLocaleString()}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleEditClick(item)}
                className="flex items-center gap-1 px-4 py-2 bg-blue-50 text-blue-600 border border-blue-100 rounded-lg hover:bg-blue-100 hover:border-blue-200 transition"
              >
                <Edit className="w-4 h-4" />
                <span className="text-sm">编辑</span>
              </button>
              <button
                onClick={() => handleDeleteClick(item)}
                className="flex items-center justify-center px-4 py-2 bg-white text-gray-400 border border-gray-200 rounded-lg hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition"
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
