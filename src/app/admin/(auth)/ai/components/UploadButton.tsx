"use client";

import { useRef } from "react";
import { Plus } from "lucide-react";

export default function UploadButton({ onFileSelected }: { onFileSelected: (file: File) => void }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleClick = () => fileInputRef.current?.click();
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
  };

  return (
    <>
      <button
        onClick={handleClick}
        className="flex items-center justify-center w-10 h-10 bg-gray-100 rounded-full hover:bg-gray-200 transition"
        title="上传图片"
      >
        <Plus className="w-5 h-5 text-gray-600" />
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleChange}
      />
    </>
  );
}
