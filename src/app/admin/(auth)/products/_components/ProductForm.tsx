"use client";

import Image from "next/image";
import { useState } from "react";

type ProductFormInitial = {
  id?: number;
  product_type?: string | null;
  product_name?: string | null;
  specification?: string | null;
  thickness?: string | null;
  factory?: string | null;
  material?: string | null;
  standard?: string | null;
  origin?: string | null;
  features?: string | null;
  description?: string | null;
  main_image?: string | null;
  gallery?: string[] | null;
};

interface ProductFormProps {
  onClose: () => void;
  onOk: () => void;
  initial?: ProductFormInitial;
}

export default function ProductForm({ onClose, onOk, initial }: ProductFormProps) {
  const [form, setForm] = useState({
    product_type: initial?.product_type || "",
    product_name: initial?.product_name || "",
    specification: initial?.specification || "",
    thickness: initial?.thickness || "",
    factory: initial?.factory || "",
    material: initial?.material || "",
    standard: initial?.standard || "",
    origin: initial?.origin || "",
    features: initial?.features || "",
    description: initial?.description || "",
    tax_price: "",
    net_price: "",
    main_image: initial?.main_image || "",
    gallery: initial?.gallery || [],
  });

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  // ✅ 上传文件函数
  async function handleFileUpload(file: File, isGallery = false) {
    const formData = new FormData();
    formData.append("file", file);

    try {
      setUploading(true);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();

      if (data.ok && data.url) {
        if (isGallery) {
          setForm((prev) => ({ ...prev, gallery: [...(prev.gallery || []), data.url] }));
        } else {
          setForm((prev) => ({ ...prev, main_image: data.url }));
        }
      } else {
        alert("❌ 上传失败：" + (data.msg || "未知错误"));
      }
    } catch (err) {
      console.error(err);
      alert("❌ 上传出错");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const method = initial ? "PUT" : "POST";
    const url = initial ? `/api/admin/products/${initial.id}` : `/api/admin/products`;

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setLoading(false);

    if (data.ok) {
      alert("✅ 产品已保存！");
      onOk();
    } else {
      alert(`❌ 保存失败：${data.msg || "未知错误"}`);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl mx-4 my-10 p-6 overflow-y-auto max-h-[90vh] relative">
        {/* 关闭按钮 */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 text-gray-500 hover:text-gray-700 text-xl"
        >
          ✕
        </button>

        <h2 className="text-xl font-semibold mb-6">{initial ? "编辑产品" : "新建产品"}</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 产品类型与名称 */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">产品类型</label>
              <input
                className="border rounded w-full p-2"
                value={form.product_type}
                onChange={(e) => setForm({ ...form, product_type: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">产品名称</label>
              <input
                className="border rounded w-full p-2"
                value={form.product_name}
                onChange={(e) => setForm({ ...form, product_name: e.target.value })}
              />
            </div>
          </div>

          {/* 规格 厚度 厂家 */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">规格</label>
              <input
                className="border rounded w-full p-2"
                value={form.specification}
                onChange={(e) => setForm({ ...form, specification: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">厚度</label>
              <input
                className="border rounded w-full p-2"
                value={form.thickness}
                onChange={(e) => setForm({ ...form, thickness: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">厂家</label>
              <input
                className="border rounded w-full p-2"
                value={form.factory}
                onChange={(e) => setForm({ ...form, factory: e.target.value })}
              />
            </div>
          </div>

          {/* 材质 执行标准 产地 */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">材质</label>
              <input
                className="border rounded w-full p-2"
                value={form.material}
                onChange={(e) => setForm({ ...form, material: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">执行标准</label>
              <input
                className="border rounded w-full p-2"
                value={form.standard}
                onChange={(e) => setForm({ ...form, standard: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">产地</label>
              <input
                className="border rounded w-full p-2"
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
              />
            </div>
          </div>

          {/* 产品特性 + 描述 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              产品特性（features）
            </label>
            <textarea
              className="border rounded w-full p-2 h-20"
              value={form.features}
              onChange={(e) => setForm({ ...form, features: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              产品描述（支持多行）
            </label>
            <textarea
              className="border rounded w-full p-2 h-24"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          {/* 主图上传 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">主图上传</label>
            {form.main_image && (
              <Image
                src={form.main_image}
                alt="主图"
                width={128}
                height={128}
                className="w-32 h-32 object-cover rounded mb-2 border"
              />
            )}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file, false);
              }}
              disabled={uploading}
            />
          </div>

          {/* 附图上传 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">附图（可多张）</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {form.gallery?.map((img: string, idx: number) => (
                <Image
                  key={idx}
                  src={img}
                  className="w-20 h-20 object-cover rounded border"
                  alt=""
                  width={80}
                  height={80}
                />
              ))}
            </div>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const files = e.target.files;
                if (files && files.length > 0) {
                  Array.from(files).forEach((f) => handleFileUpload(f, true));
                }
              }}
              disabled={uploading}
            />
          </div>

          {/* 价格 */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">含税价</label>
              <input
                type="number"
                className="border rounded w-full p-2"
                value={form.tax_price}
                onChange={(e) => setForm({ ...form, tax_price: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">不含税价</label>
              <input
                type="number"
                className="border rounded w-full p-2"
                value={form.net_price}
                onChange={(e) => setForm({ ...form, net_price: e.target.value })}
              />
            </div>
          </div>

          {/* 按钮 */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 rounded-lg hover:bg-gray-300"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {loading ? "保存中…" : "保存"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
