"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  CheckCircle,
  Loader2,
  Info,
  RefreshCw,
  Pencil,
  Navigation,
  MapPin,
} from "lucide-react";
import { PRODUCT_CATALOG, isBasePriceProduct } from "@/lib/productCatalog";
import * as XLSX from "xlsx";
import { toast } from "react-hot-toast";
import DqzSourceManager from "@/components/admin/DqzSourceManager";
import MapPicker from "@/components/common/MapPicker";

type UploadDraftItem = {
  batchId: string;
  status: string;
  productLabel: string;
  sourceName: string;
  warehouseName?: string | null;
  totalCount: number;
  warningCount: number;
  createdAt: string;
  reviewUrl: string;
};

type UploadDraftGroups = {
  base: UploadDraftItem[];
  pipe: UploadDraftItem[];
  profile: UploadDraftItem[];
};

export default function PriceUploadSection() {
  const router = useRouter();
  const [productCode, setProductCode] = useState("");
  const [factory, setFactory] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [includeTax, setIncludeTax] = useState(true);
  const [discountRate, setDiscountRate] = useState("0.08");
  const [profitWithTax, setProfitWithTax] = useState("30");
  const [profitWithoutTax, setProfitWithoutTax] = useState("30");
  const [mapOpen, setMapOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [draftGroups, setDraftGroups] = useState<UploadDraftGroups>({
    base: [],
    pipe: [],
    profile: [],
  });
  const [draftLoading, setDraftLoading] = useState(false);

  const currentProduct = PRODUCT_CATALOG.find((p) => p.code === productCode);
  const orderedDraftItems = [
    ...draftGroups.base.map((item) => ({ ...item, categoryLabel: "基础价格类" })),
    ...draftGroups.pipe.map((item) => ({ ...item, categoryLabel: "管类" })),
    ...draftGroups.profile.map((item) => ({ ...item, categoryLabel: "型钢类" })),
  ];

  // 判定产品归属大类
  const getProductCategory = (code: string) => {
    if (isBasePriceProduct(code)) return "base";
    if (
      [
        "angle_steel",
        "angle_steel_gi",
        "u_steel",
        "u_steel_gi",
        "i_beam",
        "i_beam_gi",
        "h_steel",
        "flat_bar",
        "flat_hot_steel",
        "flat_gi_steel",
        "round_steel",
        "round_gi_steel",
      ].includes(code)
    )
      return "profile";
    if (code.includes("pipe")) return "pipe";
    if (
      [
        "galvanized_square_rect_pipe",
        "strip_galvanized_square_rect_pipe",
        "square_rect_pipe",
        "zam_square_rect_pipe",
        "pipe_black",
        "pipe_gi",
        "strip_galvanized_round_pipe",
        "zam_round_pipe",
        "spiral_weld_pipe",
      ].includes(code)
    )
      return "pipe";
    return "unknown";
  };

  const resolveProductLabel = useCallback(
    (code: string) => PRODUCT_CATALOG.find((p) => p.code === code)?.label || code || "-",
    []
  );

  const fetchUploadDrafts = useCallback(async () => {
    try {
      setDraftLoading(true);
      const [baseRes, pipeRes, profileRes] = await Promise.all([
        fetch("/api/admin/detail-price-drafts", { cache: "no-store" }),
        fetch(`/api/admin/pipe-matrix?t=${Date.now()}`, { cache: "no-store" }),
        fetch(`/api/admin/steel-profile?t=${Date.now()}`, { cache: "no-store" }),
      ]);
      const [baseData, pipeData, profileData] = await Promise.all([
        baseRes.json(),
        pipeRes.json(),
        profileRes.json(),
      ]);

      const baseItems: UploadDraftItem[] =
        baseData?.ok && Array.isArray(baseData.items)
          ? baseData.items.map((item: Record<string, unknown>) => ({
              batchId: String(item.batchId || ""),
              status: String(item.status || "待审核"),
              productLabel: String(
                item.productLabel || resolveProductLabel(String(item.productType || ""))
              ),
              sourceName: String(item.sourceName || ""),
              warehouseName: String(item.warehouseName || ""),
              totalCount: Number(item.totalCount || 0),
              warningCount: Number(item.warningCount || 0),
              createdAt: String(item.createdAt || ""),
              reviewUrl: `/admin/price-detail-drafts/${encodeURIComponent(String(item.batchId || ""))}`,
            }))
          : [];

      const pipeItems: UploadDraftItem[] =
        pipeData?.ok && Array.isArray(pipeData.list)
          ? pipeData.list
              .filter(
                (item: Record<string, unknown>) =>
                  item.mode === "draft" && item.batchId && item.importSource === "excel_raw"
              )
              .map((item: Record<string, unknown>) => ({
                batchId: String(item.batchId || ""),
                status: "待审核",
                productLabel: resolveProductLabel(String(item.productType || "")),
                sourceName: String(item.factory || ""),
                warehouseName: String(item.warehouseName || ""),
                totalCount: Number(item.rowCount || 0),
                warningCount: 0,
                createdAt: String(item.updatedAt || ""),
                reviewUrl: `/admin/prices?tab=pipe&batchId=${encodeURIComponent(String(item.batchId || ""))}`,
              }))
          : [];

      const profileItems: UploadDraftItem[] =
        profileData?.ok && Array.isArray(profileData.list)
          ? profileData.list
              .filter(
                (item: Record<string, unknown>) =>
                  item.mode === "draft" && item.batchId && item.importSource === "excel_raw"
              )
              .map((item: Record<string, unknown>) => ({
                batchId: String(item.batchId || ""),
                status: "待审核",
                productLabel: resolveProductLabel(String(item.productType || "")),
                sourceName: String(item.factory || ""),
                warehouseName: String(item.warehouseName || ""),
                totalCount: Number(item.rowCount || 0),
                warningCount: 0,
                createdAt: String(item.updatedAt || ""),
                reviewUrl: `/admin/prices?tab=steel&batchId=${encodeURIComponent(String(item.batchId || ""))}`,
              }))
          : [];

      setDraftGroups({ base: baseItems, pipe: pipeItems, profile: profileItems });
    } catch {
      setDraftGroups({ base: [], pipe: [], profile: [] });
    } finally {
      setDraftLoading(false);
    }
  }, [resolveProductLabel]);

  useEffect(() => {
    fetchUploadDrafts();
  }, [fetchUploadDrafts]);

  // 下载模板
  const handleDownloadTemplate = () => {
    if (!currentProduct) return toast.error("请先选择产品品类");

    const category = getProductCategory(productCode);
    let headers: string[] = [];
    let exampleData: unknown[] = [];

    if (category === "base") {
      headers = ["厚度", "宽度", "材质", "原始价", "备注"];
      exampleData = [{ 厚度: 2.5, 宽度: 355, 材质: "Q235", 原始价: 3850, 备注: "示例" }];
    } else if (category === "pipe") {
      headers = ["规格", "厚度", "原始价", "备注"];
      exampleData = [{ 规格: "4分", 厚度: 2.5, 原始价: 4200, 备注: "示例" }];
    } else if (category === "profile") {
      headers = ["规格", "支重", "原始价"];
      exampleData = [{ 规格: "5#", 支重: 3.85, 原始价: 3950 }];
    }

    const ws = XLSX.utils.json_to_sheet(exampleData);
    XLSX.utils.sheet_add_aoa(ws, [headers], { origin: "A1" });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "报价模板");
    XLSX.writeFile(wb, `${currentProduct.label}_报价模板.xlsx`);
  };

  // 上传逻辑
  const handleUpload = async () => {
    if (!productCode) return toast.error("请选择品类");
    if (!factory) return toast.error("请填写厂家名称");
    if (!file) return toast.error("请选择文件");

    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("productType", productCode);
    formData.append("factory", factory);
    formData.append("category", getProductCategory(productCode));
    formData.append("warehouseName", warehouseName);
    formData.append("latitude", latitude);
    formData.append("longitude", longitude);
    formData.append("includeTax", includeTax ? "1" : "0");
    formData.append("discountRate", discountRate);
    formData.append("profitWithTax", profitWithTax);
    formData.append("profitWithoutTax", profitWithoutTax);

    try {
      const res = await fetch("/api/admin/upload-dispatch", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (data.ok) {
        if (data?.mode === "detail-draft") {
          toast.success(data?.msg || `🎉 已生成厂家明细价目待审核批次 ${data.count} 条`);
        } else if (data?.mode === "draft") {
          toast.success(data?.msg || `🎉 上传成功！已生成待审核草稿 ${data.count} 条`);
        } else {
          toast.success(`🎉 上传成功！已解析入库 ${data.count} 条数据`);
        }
        await fetchUploadDrafts();
        setFile(null);
      } else {
        toast.error("上传失败: " + data.error);
      }
    } catch {
      toast.error("网络错误");
    } finally {
      setUploading(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("当前浏览器不支持定位功能");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(String(Number(pos.coords.latitude.toFixed(6))));
        setLongitude(String(Number(pos.coords.longitude.toFixed(6))));
        toast.success("已获取当前位置坐标");
      },
      () => {
        toast.error("无法获取当前位置");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-5xl mt-4">
      {/* === 左侧：Excel 智能上传 === */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-50 rounded-lg">
              <FileSpreadsheet className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-800">Excel 价格表上传</h3>
              <p className="text-[10px] text-gray-500">
                自动解析为待审核草稿，去对应矩阵页审核入库
              </p>
            </div>
          </div>
          <button
            onClick={handleDownloadTemplate}
            className="text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg border border-blue-100 transition-colors flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> 下载模板
          </button>
        </div>

        <div className="space-y-4">
          {/* 选择器行 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">选择产品</label>
              <select
                value={productCode}
                onChange={(e) => setProductCode(e.target.value)}
                className="w-full h-9 border border-gray-300 rounded-lg px-2 text-xs focus:border-blue-500 outline-none bg-white"
              >
                <option value="">-- 请选择 --</option>
                {PRODUCT_CATALOG.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">
                价格来源 (厂家)
              </label>
              <input
                type="text"
                value={factory}
                onChange={(e) => setFactory(e.target.value)}
                placeholder="如：源泰"
                className="w-full h-9 border border-gray-300 rounded-lg px-3 text-xs focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          {productCode && getProductCategory(productCode) !== "unknown" && (
            <div className="rounded-lg border border-gray-100 bg-gray-50/60 p-3">
              <div className="mb-2 text-xs font-semibold text-gray-700">上传批次参数</div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={warehouseName}
                  onChange={(e) => setWarehouseName(e.target.value)}
                  placeholder="仓库名称（可选）"
                  className="h-8 rounded-md border border-gray-300 px-2 text-xs outline-none focus:border-blue-500"
                />
                <label className="flex h-8 items-center gap-2 rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={includeTax}
                    onChange={(e) => setIncludeTax(e.target.checked)}
                  />
                  价格已含税
                </label>
                <div className="col-span-2 rounded-md border border-gray-100 bg-white p-2">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-gray-500">仓库坐标</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleUseCurrentLocation}
                        className="flex items-center gap-1 rounded border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] text-blue-600 transition-colors hover:bg-blue-100"
                      >
                        <Navigation className="h-3 w-3" />
                        当前位置
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapOpen(true)}
                        className="flex items-center gap-1 rounded border border-purple-100 bg-purple-50 px-2 py-0.5 text-[10px] text-purple-600 transition-colors hover:bg-purple-100"
                      >
                        <MapPin className="h-3 w-3" />
                        地图选点
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      placeholder="纬度 Latitude"
                      className="h-8 rounded-md border border-gray-300 px-2 text-xs outline-none focus:border-blue-500"
                    />
                    <input
                      type="number"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      placeholder="经度 Longitude"
                      className="h-8 rounded-md border border-gray-300 px-2 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <input
                  type="number"
                  value={discountRate}
                  onChange={(e) => setDiscountRate(e.target.value)}
                  placeholder="下浮点"
                  className="h-8 rounded-md border border-gray-300 px-2 text-xs outline-none focus:border-blue-500"
                />
                <input
                  type="number"
                  value={profitWithTax}
                  onChange={(e) => setProfitWithTax(e.target.value)}
                  placeholder="要票利润"
                  className="h-8 rounded-md border border-gray-300 px-2 text-xs outline-none focus:border-blue-500"
                />
                <input
                  type="number"
                  value={profitWithoutTax}
                  onChange={(e) => setProfitWithoutTax(e.target.value)}
                  placeholder="不要票利润"
                  className="col-span-2 h-8 rounded-md border border-gray-300 px-2 text-xs outline-none focus:border-blue-500"
                />
              </div>
              <p className="mt-2 text-[10px] text-gray-400">
                Excel
                中的价格按原始进价处理；审核入库时会用这些参数计算最终含税/不含税价，并同步仓库坐标。
              </p>
            </div>
          )}

          {/* 上传区域 */}
          <div className="relative border-2 border-dashed border-gray-200 bg-gray-50/50 hover:bg-blue-50/20 hover:border-blue-300 rounded-xl h-32 flex flex-col items-center justify-center transition-all cursor-pointer">
            <input
              type="file"
              accept=".xls,.xlsx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            {file ? (
              <div className="text-center">
                <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-700">{file.name}</p>
                <p className="text-xs text-gray-400 mt-1">{(file.size / 1024).toFixed(1)} KB</p>
              </div>
            ) : (
              <div className="text-center">
                <UploadCloud className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-xs text-gray-500">点击或拖拽上传 Excel</p>
              </div>
            )}
          </div>

          {/* 提示信息 */}
          {currentProduct && (
            <div className="flex items-start gap-2 bg-blue-50 p-2 rounded text-[10px] text-blue-600">
              <Info className="w-3 h-3 mt-0.5 shrink-0" />
              <span>
                当前选择：<strong>{currentProduct.label}</strong>。 系统将解析并写入
                <strong>
                  {getProductCategory(productCode) === "base"
                    ? " 厂家明细价目待审核列表"
                    : getProductCategory(productCode) === "pipe"
                      ? " 管类矩阵待审核列表"
                      : " 型钢矩阵待审核列表"}
                </strong>
                。
              </span>
            </div>
          )}
        </div>

        <button
          onClick={handleUpload}
          disabled={uploading || !file}
          className={`mt-5 w-full py-2.5 rounded-lg text-white text-xs font-medium flex items-center justify-center gap-2 transition-all ${
            uploading || !file
              ? "bg-gray-300 cursor-not-allowed"
              : "bg-blue-600 hover:bg-blue-700 shadow-md hover:shadow-lg"
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> 处理中...
            </>
          ) : (
            "确认解析并生成待审核"
          )}
        </button>

        <div className="mt-5 border-t border-gray-100 pt-4">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-xs font-bold text-gray-700">价格表上传待审核</h4>
            <button
              type="button"
              onClick={fetchUploadDrafts}
              disabled={draftLoading}
              className="flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-800 disabled:text-gray-400"
            >
              <RefreshCw className={`h-3 w-3 ${draftLoading ? "animate-spin" : ""}`} />
              {draftLoading ? "刷新中" : "刷新列表"}
            </button>
          </div>

          <div className="space-y-3">
            {orderedDraftItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 py-8 text-center text-xs text-gray-400">
                暂无上传待审核价格表
              </div>
            ) : (
              orderedDraftItems.map((item) => (
                <div
                  key={`${item.categoryLabel}:${item.batchId}`}
                  className="rounded-lg border border-gray-200 bg-white p-4 transition-all hover:border-blue-100 hover:bg-blue-50/20 hover:shadow-sm"
                >
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-gray-800">{item.productLabel}</span>
                        <span className="rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                          {item.sourceName || "未填厂家"}
                        </span>
                        <span className="rounded-full border border-amber-100 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                          {item.categoryLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500">
                        <span>
                          状态: <b className="text-gray-700">{item.status}</b>
                        </span>
                        <span>
                          行数: <b className="text-gray-700">{item.totalCount}</b>
                          {item.warningCount ? (
                            <b className="ml-1 text-amber-600">({item.warningCount} 异常)</b>
                          ) : null}
                        </span>
                        <span>仓库: {item.warehouseName || "-"}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-gray-400">
                        上传时间:{" "}
                        {item.createdAt ? item.createdAt.slice(0, 16).replace("T", " ") : "-"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => router.push(item.reviewUrl)}
                      className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-blue-100 bg-blue-50 px-4 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      审核
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* === 右侧：dqz 采集源管理 === */}
      <DqzSourceManager />
      <MapPicker
        visible={mapOpen}
        onClose={() => setMapOpen(false)}
        onSelect={(lat, lng) => {
          setLatitude(String(Number(lat.toFixed(6))));
          setLongitude(String(Number(lng.toFixed(6))));
        }}
      />
    </div>
  );
}
