"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Upload, FileText, CheckCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function MemoryUploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [module, setModule] = useState("项目源码");

  async function handleUpload() {
    if (!file) return alert("请先选择要上传的文件");
    setUploading(true);
    setMessage("");

    const formData = new FormData();
    formData.append("file", file);
    formData.append("module", module);

    try {
      const res = await fetch("/api/memory/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setMessage(data.message || "上传完成 ✅");
    } catch (err) {
      setMessage("❌ 上传失败：" + String(err));
    } finally {
      setUploading(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <motion.div
        className="max-w-2xl mx-auto bg-white rounded-2xl shadow p-8"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className="text-2xl font-bold mb-6 text-gray-800 flex items-center gap-2">
          <FileText className="text-green-600" /> AI 记忆系统文件上传
        </h1>

        <div className="mb-4">
          <label className="block mb-2 text-gray-600 font-medium">模块名称（用于分类）</label>
          <input
            type="text"
            value={module}
            onChange={(e) => setModule(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-500 focus:outline-none"
            placeholder="例如：前端代码、后端API、数据库模型"
          />
        </div>

        <div className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-xl p-8 mb-6 bg-gray-50 hover:bg-gray-100 transition">
          <Upload className="w-12 h-12 text-gray-500 mb-2" />
          <p className="text-gray-500 mb-3">拖拽 ZIP 文件到此处，或点击下方按钮选择文件</p>
          <input
            type="file"
            accept=".zip"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="hidden"
            id="fileInput"
          />
          <label
            htmlFor="fileInput"
            className="cursor-pointer bg-green-600 text-white px-5 py-2 rounded-lg hover:bg-green-700 transition"
          >
            选择文件
          </label>
          {file && <p className="mt-3 text-sm text-gray-600">已选择：{file.name}</p>}
        </div>

        <Button
          onClick={handleUpload}
          disabled={!file || uploading}
          className="w-full bg-green-600 hover:bg-green-700 text-white py-3 text-lg rounded-lg"
        >
          {uploading ? (
            <span className="flex items-center justify-center gap-2">
              <Loader2 className="animate-spin" /> 上传中...
            </span>
          ) : (
            "上传文件"
          )}
        </Button>

        {message && (
          <motion.div
            className="mt-6 p-4 rounded-lg text-center bg-gray-50 border"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            {message.includes("✅") ? (
              <p className="text-green-700 font-medium flex justify-center items-center gap-2">
                <CheckCircle className="text-green-600" /> {message}
              </p>
            ) : (
              <p className="text-gray-700">{message}</p>
            )}
          </motion.div>
        )}
      </motion.div>
    </main>
  );
}
