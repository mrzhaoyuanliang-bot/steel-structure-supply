"use client";

import { useEffect, useState } from "react";
import { Loader2, FileText, Link2, Clock } from "lucide-react";

type UploadLog = {
  file_name?: string | null;
  record_count?: number | null;
  file_url?: string | null;
  upload_time?: string | null;
};

export default function UploadLogsPage() {
  const [logs, setLogs] = useState<UploadLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/upload-logs")
      .then((res) => res.json())
      .then((data) => {
        const safeLogs = data && Array.isArray(data.logs) ? (data.logs as UploadLog[]) : [];
        setLogs(safeLogs);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-60 text-gray-500">
        <Loader2 className="animate-spin mr-2" /> 加载中...
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-xl font-bold">📂 上传记录</h1>

      {logs.length === 0 ? (
        <p className="text-gray-500 text-center mt-10">暂无上传记录</p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-md">
          <table className="min-w-full text-center text-sm">
            <thead className="bg-gray-100 text-gray-700 font-semibold">
              <tr>
                <th className="py-2 px-4">文件名</th>
                <th className="py-2 px-4">记录条数</th>
                <th className="py-2 px-4">存储位置</th>
                <th className="py-2 px-4">上传时间</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log, index) => (
                <tr key={index} className="border-t hover:bg-gray-50">
                  <td className="py-2 px-4 flex items-center justify-center space-x-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>{log.file_name}</span>
                  </td>
                  <td className="py-2 px-4 text-green-700 font-semibold">{log.record_count}</td>
                  <td className="py-2 px-4 text-blue-600 underline">
                    <a href={log.file_url} target="_blank" rel="noopener noreferrer">
                      <Link2 className="inline w-4 h-4 mr-1" />
                      {log.file_url?.includes("uploads") ? "本地存储" : "OSS 文件"}
                    </a>
                  </td>
                  <td className="py-2 px-4 text-gray-500 text-sm flex items-center justify-center space-x-1">
                    <Clock className="w-4 h-4" />
                    <span>{log.upload_time?.slice(0, 19)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
