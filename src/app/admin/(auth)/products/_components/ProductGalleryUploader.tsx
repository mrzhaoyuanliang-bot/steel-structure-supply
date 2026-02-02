"use client";

import Image from "next/image";
import React, { useRef, useState } from "react";

type Props = {
  value: string[]; // 当前已上传的图片 URL 列表（来自 products.gallery）
  onChange: (urls: string[]) => void; // 变更回调，外层负责把结果写回表单/数据库
  uploadPath?: string; // 可选，自定义上传接口（默认 /api/admin/products/upload）
  disabled?: boolean;
};

export default function ProductGalleryUploader({
  value,
  onChange,
  uploadPath = "/api/admin/products/upload",
  disabled,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);

    const nextUrls: string[] = [...value];

    try {
      // 逐张上传，避免一次 FormData 太大 & 便于失败重试
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        // 你的 upload 路由读取 `file` 字段并返回 { url: "/uploads/xxx.jpg" }
        const res = await fetch(uploadPath, { method: "POST", body: fd });
        if (!res.ok) throw new Error("上传失败");
        const data = await res.json();
        if (data?.url) nextUrls.push(data.url);
      }

      onChange(nextUrls);
    } catch (e) {
      console.error(e);
      alert("有图片上传失败，请重试。");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function removeAt(idx: number) {
    const copy = [...value];
    copy.splice(idx, 1);
    onChange(copy);
  }

  return (
    <div className="space-y-3">
      <div
        className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition ${
          disabled ? "opacity-50 cursor-not-allowed" : "hover:bg-gray-50"
        }`}
        onClick={() => !disabled && inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
          disabled={disabled}
        />
        <p className="text-sm text-gray-600">
          {uploading ? "正在上传..." : "点击或拖拽图片到此上传（支持多图）"}
        </p>
      </div>

      {/* 缩略图网格 */}
      {value?.length > 0 ? (
        <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
          {value.map((url, i) => (
            <div key={url + i} className="relative group">
              <Image
                src={url}
                alt={`gallery-${i}`}
                width={240}
                height={112}
                className="w-full h-28 object-cover rounded-lg border"
              />
              <button
                type="button"
                onClick={() => removeAt(i)}
                className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition"
              >
                删除
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-gray-400">暂无附图</p>
      )}
    </div>
  );
}
