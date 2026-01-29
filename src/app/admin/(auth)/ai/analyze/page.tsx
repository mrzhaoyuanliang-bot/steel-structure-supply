"use client";

import { useState } from "react";
import { Upload, FileText, Loader2 } from "lucide-react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function AiAnalyzePage() {
  const [file, setFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    module: string;
    aiSummary: string;
    files: Array<{ file: string; content: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ✅ 上传文件并写入数据库
  async function handleUpload() {
    if (!file) {
      alert("请先选择一个 ZIP 文件！");
      return;
    }

    setAnalyzing(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("module", "项目源码");

      const res = await fetch("/api/memory/save", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || "上传失败");

      // 上传成功后自动调用 /api/memory/analyze
      const analyzeRes = await fetch("/api/memory/analyze?module=项目源码");
      const analyzeJson = await analyzeRes.json();

      if (!analyzeJson.success) throw new Error(analyzeJson.message || "分析失败");

      setResult(analyzeJson);
    } catch (err: any) {
      console.error("❌ 上传或分析失败:", err);
      setError(
        err instanceof Error ? (err instanceof Error ? err.message : String(err)) : "未知错误"
      );
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      {/* ===== 标题部分 ===== */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <FileText className="text-indigo-600" /> 项目源码分析器
        </h1>
      </div>

      {/* ===== 上传区域 ===== */}
      <Card className="border border-gray-200 mb-6">
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-700 flex items-center gap-2">
            <Upload className="text-indigo-500" /> 上传 ZIP 文件
          </h2>
        </CardHeader>
        <CardContent>
          <input
            type="file"
            accept=".zip"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="block w-full text-sm text-gray-600 mb-3"
          />
          <button
            onClick={handleUpload}
            disabled={analyzing}
            className={`px-4 py-2 rounded-md text-white ${
              analyzing ? "bg-gray-400" : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            {analyzing ? (
              <>
                <Loader2 className="inline w-4 h-4 animate-spin mr-2" />
                正在分析中...
              </>
            ) : (
              "上传并分析"
            )}
          </button>
        </CardContent>
      </Card>

      {/* ===== 分析结果 ===== */}
      {error && (
        <div className="text-red-600 bg-red-50 border border-red-200 rounded-md p-3 mb-4">
          ❌ {error}
        </div>
      )}

      {result && (
        <Card className="border border-gray-200">
          <CardHeader>
            <h2 className="text-lg font-semibold text-indigo-700">模块：{result.module}</h2>
          </CardHeader>
          <CardContent>
            <p className="text-gray-800 whitespace-pre-wrap leading-relaxed mb-4">
              {result.aiSummary}
            </p>
            <h3 className="font-semibold text-gray-600 mb-2">📂 文件列表（前10个）</h3>
            <ul className="text-sm space-y-1 text-gray-700">
              {result.files.map((f: { file: string; content: string }, i: number) => (
                <li key={i}>
                  <b>{f.file}</b>：{f.content.slice(0, 80)}...
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
