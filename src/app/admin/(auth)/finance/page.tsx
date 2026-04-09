// src/app/admin/(auth)/finance/page.tsx
"use client";

import { useState, useEffect } from "react";
import { Upload, Loader2, FileText, RefreshCw } from "lucide-react";
import { formatDateInShanghai } from "@/lib/date";

interface FinanceRecord {
  id: number;
  category: string;
  type?: string;
  amount: number;
  currency: string;
  record_date: string;
  remark?: string;
  file_url?: string;
  source?: string;
}

export default function FinancePage() {
  const [records, setRecords] = useState<FinanceRecord[]>([]);

  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // ✅ 加载历史账单记录
  useEffect(() => {
    async function fetchRecords() {
      const res = await fetch("/api/admin/finance/list");
      const data = await res.json();
      if (data.success) setRecords(data.records);
    }
    fetchRecords();
  }, []);

  // ✅ 上传图片并自动识别 + 入库
  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setMessage("上传中，AI 正在识别票据...");

    try {
      const formData = new FormData();
      formData.append("file", file);

      // Step 1️⃣ 上传 → OCR识别
      const ocrRes = await fetch("/api/admin/ocr-bill", {
        method: "POST",
        body: formData,
      });
      const ocrData = await ocrRes.json();

      if (!ocrData.success) throw new Error(ocrData.error || "OCR识别失败");

      setMessage("识别完成，正在保存入账...");

      // Step 2️⃣ 保存数据库
      const saveRes = await fetch("/api/admin/finance/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ocrData.result),
      });
      const saveData = await saveRes.json();

      if (saveData.success) {
        setRecords((prev) => [saveData.record, ...prev]);
        setMessage("✅ 入账成功！");
      } else {
        setMessage("❌ 入库失败：" + saveData.error);
      }
    } catch (err) {
      setMessage(
        "❌ 上传或识别出错：" +
          (err instanceof Error ? err.message : typeof err === "string" ? err : "未知错误")
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-8">
      {/* 顶部标题栏 */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <FileText className="text-blue-600 w-6 h-6" /> AI记账助手
          </h1>
          <p className="text-sm text-gray-500 mt-1">上传票据或发票，AI自动识别并入账。</p>
        </div>

        <label className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg shadow hover:bg-blue-700 cursor-pointer">
          <Upload className="w-4 h-4" />
          上传票据
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleUpload}
            disabled={uploading}
          />
        </label>
      </div>

      {/* 状态提示 */}
      {message && (
        <div
          className={`mb-4 text-sm p-3 rounded-lg ${
            message.startsWith("✅")
              ? "bg-green-50 text-green-700 border border-green-200"
              : message.startsWith("❌")
                ? "bg-red-50 text-red-700 border border-red-200"
                : "bg-blue-50 text-blue-700 border border-blue-200"
          }`}
        >
          {uploading && <Loader2 className="animate-spin inline-block w-4 h-4 mr-2" />}
          {message}
        </div>
      )}

      {/* 收支记录表 */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-700 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-gray-500" /> 财务记录
          </h2>
          <p className="text-sm text-gray-500">共 {records.length} 条记录</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-t border-gray-100">
            <thead className="bg-gray-100 text-gray-700">
              <tr>
                <th className="px-4 py-2">日期</th>
                <th className="px-4 py-2">类型</th>
                <th className="px-4 py-2">金额</th>
                <th className="px-4 py-2">备注</th>
                <th className="px-4 py-2">来源</th>
                <th className="px-4 py-2">凭证</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-2">{formatDateInShanghai(r.record_date)}</td>
                  <td className="px-4 py-2">{r.category}</td>
                  <td
                    className={`px-4 py-2 font-medium ${
                      r.category.includes("收入") ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    ¥{r.amount.toFixed(2)}
                  </td>
                  <td className="px-4 py-2">{r.remark || "-"}</td>
                  <td className="px-4 py-2">{r.source || "-"}</td>
                  <td className="px-4 py-2">
                    {r.file_url ? (
                      <a
                        href={r.file_url}
                        target="_blank"
                        className="text-blue-600 hover:underline"
                      >
                        查看
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {records.length === 0 && <p className="text-center text-gray-400 py-8">暂无记账记录</p>}
      </div>
    </main>
  );
}
