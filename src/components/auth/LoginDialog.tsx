"use client";

import { useState } from "react";

type LoginDialogProps = {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: unknown) => void;
};

export default function LoginDialog({ open, onClose, onSuccess }: LoginDialogProps) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);

  const sendCode = async () => {
    await fetch("/api/auth/send-code", {
      method: "POST",
      body: JSON.stringify({ phone }),
    });
    setSent(true);
  };

  const verifyCode = async () => {
    const res = await fetch("/api/auth/verify-code", {
      method: "POST",
      body: JSON.stringify({ phone, code }),
    });
    const json = await res.json();
    if (json.ok) {
      onSuccess(json.user);
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center">
      <div className="bg-white p-6 rounded-xl w-[340px]">
        <h2 className="font-bold text-lg mb-4">手机验证码登录</h2>

        <input
          className="border p-2 w-full rounded mb-3"
          placeholder="手机号"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        {sent && (
          <input
            className="border p-2 w-full rounded mb-3"
            placeholder="验证码"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        )}

        {!sent ? (
          <button className="bg-blue-500 text-white p-2 w-full rounded" onClick={sendCode}>
            获取验证码
          </button>
        ) : (
          <button className="bg-green-600 text-white p-2 w-full rounded" onClick={verifyCode}>
            登录
          </button>
        )}

        <button className="p-2 text-gray-500 mt-2 w-full" onClick={onClose}>
          取消
        </button>
      </div>
    </div>
  );
}
