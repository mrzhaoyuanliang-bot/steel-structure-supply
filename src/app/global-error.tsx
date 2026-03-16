"use client";

import { useEffect } from "react";

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("Global app error:", error);
  }, [error]);

  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-gray-50">
        <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
          <p className="text-sm font-medium text-green-700">系统异常</p>
          <h2 className="mt-3 text-2xl font-bold text-gray-900">页面暂时不可用</h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-gray-600">
            应用在渲染过程中发生了错误。您可以立即重试；如果仍未恢复，请稍后再访问。
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-full bg-green-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-green-700"
            >
              重新加载
            </button>
            <button
              type="button"
              onClick={() => window.location.assign("/")}
              className="rounded-full border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:text-gray-900"
            >
              返回首页
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
