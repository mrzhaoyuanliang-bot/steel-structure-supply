"use client";

import { useState, useEffect } from "react";

export default function TestMobilePage() {
  const [isMobile, setIsMobile] = useState(false);
  const [userAgent, setUserAgent] = useState("");
  const [screenWidth, setScreenWidth] = useState<number | null>(null);

  useEffect(() => {
    const mobile = /Mobi|Android|iPhone/i.test(navigator.userAgent);
    setIsMobile(mobile);
    setUserAgent(navigator.userAgent);
    setScreenWidth(window.innerWidth);
  }, []);

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">移动端检测测试</h1>
      <div className="space-y-2">
        <p>
          <strong>isMobile:</strong> {isMobile ? "是" : "否"}
        </p>
        <p>
          <strong>UserAgent:</strong> {userAgent}
        </p>
        <p>
          <strong>屏幕宽度:</strong> {screenWidth ?? "-"}px
        </p>
        <p>
          <strong>是否小于768px:</strong>{" "}
          {screenWidth == null ? "-" : screenWidth < 768 ? "是" : "否"}
        </p>
      </div>

      <button
        className="mt-4 px-4 py-2 bg-blue-500 text-white rounded"
        onClick={() => {
          alert(`当前移动端状态: ${isMobile ? "是" : "否"}`);
        }}
      >
        测试弹窗
      </button>
    </div>
  );
}
