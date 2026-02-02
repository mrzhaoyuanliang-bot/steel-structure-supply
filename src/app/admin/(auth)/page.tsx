"use client";

import { useEffect, useState } from "react";
import { ReactNode } from "react";
import { Loader2, CheckCircle, XCircle } from "lucide-react";

type DashboardStats = {
  today_uploads?: number;
  product_count?: number;
};

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await fetch("/api/admin/stats");
        const data = await res.json();
        setStats(data);
      } catch (err) {
        console.error("❌ 获取仪表盘数据失败:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    // ✅ 每 30 秒自动刷新一次仪表盘
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  if (loading)
    return (
      <div className="flex justify-center items-center h-60 text-gray-500">
        <Loader2 className="animate-spin mr-2" /> 加载中...
      </div>
    );

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">仪表盘</h1>

      <div className="grid md:grid-cols-3 gap-4">
        <Card title="今日价格上传">
          {(stats?.today_uploads ?? 0) > 0 ? (
            <span className="flex items-center text-green-600 font-semibold">
              <CheckCircle className="w-5 h-5 mr-2" /> 已上传 ({stats?.today_uploads ?? 0})
            </span>
          ) : (
            <span className="flex items-center text-gray-500 font-semibold">
              <XCircle className="w-5 h-5 mr-2" /> 未上传
            </span>
          )}
        </Card>

        <Card title="产品总数">
          <span className="text-blue-600 font-bold">{stats?.product_count ?? 0}</span>
        </Card>

        <Card title="收藏总数">—</Card>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border p-4">
      <div className="text-gray-500 text-sm mb-1">{title}</div>
      <div className="text-lg font-bold">{children}</div>
    </div>
  );
}
