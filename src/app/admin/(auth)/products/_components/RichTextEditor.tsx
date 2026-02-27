"use client";

import React, { useMemo, useState } from "react";

type Props = {
  label?: string;
  placeholder?: string;
  value?: string;
  onChange?: (v: string) => void;
  rows?: number;
  disabled?: boolean;
  hint?: string;
};

export default function RichTextEditor({
  label,
  placeholder,
  value = "",
  onChange,
  rows = 6,
  disabled,
  hint,
}: Props) {
  const [preview, setPreview] = useState(false);

  const rendered = useMemo(() => {
    // 轻量“渲染”：支持换行与简单的列表符号（- 或 *）换行显示
    const lines = value.split("\n");
    return (
      <div className="prose prose-sm max-w-none">
        {lines.map((line, idx) => {
          if (/^\s*[-*]\s+/.test(line)) {
            return (
              <div key={idx} className="flex items-start gap-2">
                <span>•</span>
                <span className="whitespace-pre-wrap">{line.replace(/^\s*[-*]\s+/, "")}</span>
              </div>
            );
          }
          return (
            <p key={idx} className="whitespace-pre-wrap">
              {line}
            </p>
          );
        })}
      </div>
    );
  }, [value]);

  return (
    <div className="space-y-2">
      {label ? <label className="text-sm font-medium">{label}</label> : null}

      {!preview ? (
        <textarea
          className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-green-500"
          rows={rows}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
        />
      ) : (
        <div className="border rounded-lg px-3 py-2 text-sm min-h-[120px] bg-gray-50">
          {value ? rendered : <span className="text-gray-400">（无内容）</span>}
        </div>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-400">{hint}</span>
        <button
          type="button"
          onClick={() => setPreview((v) => !v)}
          className="text-xs px-2 py-1 rounded border hover:bg-gray-50 transition"
        >
          {preview ? "返回编辑" : "预览"}
        </button>
      </div>
    </div>
  );
}
