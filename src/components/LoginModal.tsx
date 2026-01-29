// src/components/LoginModal.tsx
"use client";

import { useState } from "react";

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (phone: string) => void;
}

export default function LoginModal({ isOpen, onClose, onLogin }: LoginModalProps) {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = () => {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      setError("请输入正确的手机号");
      return;
    }

    localStorage.setItem("user", phone);
    onLogin(phone);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[999]">
      <div className="bg-white rounded-xl shadow-lg p-8 w-[90%] max-w-sm">
        <h2 className="text-xl font-bold mb-4 text-center">登录钢信通</h2>
        <p className="text-sm text-gray-500 mb-4 text-center">输入手机号以查看收藏和报价</p>
        <input
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="请输入手机号"
          className="w-full border border-gray-300 rounded-md px-3 py-2 mb-3 text-center focus:outline-none focus:ring-2 focus:ring-yellow-400"
        />
        {error && <p className="text-red-500 text-sm text-center mb-2">{error}</p>}
        <button
          onClick={handleSubmit}
          className="w-full bg-yellow-500 text-white py-2 rounded-md hover:bg-yellow-400 transition"
        >
          登录
        </button>
        <button
          onClick={onClose}
          className="w-full mt-2 text-gray-500 hover:text-gray-700 transition"
        >
          取消
        </button>
      </div>
    </div>
  );
}
