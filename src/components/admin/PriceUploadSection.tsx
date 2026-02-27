"use client";

import { useState } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  ScanLine,
  Download,
  CheckCircle,
  Loader2,
  Info,
} from "lucide-react";
import { PRODUCT_CATALOG } from "@/lib/productCatalog";
import * as XLSX from "xlsx";
import { toast } from "react-hot-toast";

export default function PriceUploadSection() {
  const [productCode, setProductCode] = useState("");
  const [factory, setFactory] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const currentProduct = PRODUCT_CATALOG.find((p) => p.code === productCode);

  // 判定产品归属大类
  const getProductCategory = (code: string) => {
    if (["strip_hot", "coil_hot"].includes(code)) return "base";
    if (code.includes("pipe") || code.includes("gi")) return "pipe";
    if (["angle_steel", "channel_steel", "i_beam", "h_beam", "flat_bar"].includes(code))
      return "profile";
    return "unknown";
  };

  // 下载模板
  const handleDownloadTemplate = () => {
    if (!currentProduct) return toast.error("请先选择产品品类");

    const category = getProductCategory(productCode);
    let headers: string[] = [];
    let exampleData: unknown[] = [];

    if (category === "base") {
      headers = ["厚度", "宽度", "材质", "含税价", "备注"];
      exampleData = [{ 厚度: 2.5, 宽度: 355, 材质: "Q235", 含税价: 3850, 备注: "示例" }];
    } else if (category === "pipe") {
      headers = ["规格", "厚度", "含税价", "不含税价"];
      exampleData = [{ 规格: "4分", 厚度: 2.5, 含税价: 4200, 不含税价: 3900 }];
    } else if (category === "profile") {
      headers = ["规格", "支重", "含税价"];
      exampleData = [{ 规格: "5#", 支重: 3.85, 含税价: 3950 }];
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

    try {
      const res = await fetch("/api/admin/upload-dispatch", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (data.ok) {
        toast.success(`🎉 上传成功！已解析入库 ${data.count} 条数据`);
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
              <p className="text-[10px] text-gray-500">自动识别品类并分发到对应数据库</p>
            </div>
          </div>
          <button
            onClick={handleDownloadTemplate}
            className="text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg border border-blue-100 transition-colors flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> 下载模板
          </button>
        </div>

        <div className="space-y-4 flex-1">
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
                当前选择：<strong>{currentProduct.label}</strong>。 系统将解析数据并存入
                <strong>
                  {getProductCategory(productCode) === "base"
                    ? " 基础价格表"
                    : getProductCategory(productCode) === "pipe"
                      ? " 管材矩阵表"
                      : " 型钢矩阵表"}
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
            "确认解析并入库"
          )}
        </button>
      </div>

      {/* === 右侧：AI 识别 (占位) === */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex flex-col opacity-80 hover:opacity-100 transition-opacity">
        <div className="flex items-center gap-2 mb-6">
          <div className="p-2 bg-emerald-50 rounded-lg">
            <ScanLine className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-800">图片识别上传 (AI)</h3>
            <p className="text-[10px] text-gray-500">支持 JPG/PNG/PDF，自动提取表格</p>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-center items-center text-center space-y-4 bg-gray-50/50 rounded-xl border border-dashed border-gray-200 p-8">
          <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-sm">
            <ScanLine className="w-6 h-6 text-emerald-500" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-gray-700">功能开发中</h4>
            <p className="text-xs text-gray-400 mt-2 leading-relaxed">
              供应商直接对价格表拍照，
              <br />
              AI 自动识别并清洗数据入库。
            </p>
          </div>
          <button
            disabled
            className="px-4 py-2 bg-gray-200 text-gray-500 text-xs rounded-lg cursor-not-allowed"
          >
            暂未开放
          </button>
        </div>
      </div>
    </div>
  );
}
