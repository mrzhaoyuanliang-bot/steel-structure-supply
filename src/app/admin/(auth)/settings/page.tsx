"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

type FormState = {
  company_name: string;
  banner_title: string;
  banner_subtitle: string;
  slogan: string;
  contact_phone: string;
  contact_wechat: string;
  about_us: string;
};

type WechatPreviewItem = {
  url: string;
  file: File | null;
};

const EMPTY_FORM: FormState = {
  company_name: "",
  banner_title: "",
  banner_subtitle: "",
  slogan: "",
  contact_phone: "",
  contact_wechat: "",
  about_us: "",
};

export default function AdminSettingsPage() {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [logo, setLogo] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [wechatQrs, setWechatQrs] = useState<WechatPreviewItem[]>([]);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [bannerRemoved, setBannerRemoved] = useState(false);
  const [wechatRemoved, setWechatRemoved] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const wechatInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function fetchSettings() {
      try {
        const res = await fetch("/api/admin/settings");
        const result = await res.json();
        if (result.ok && result.data) {
          const phoneList = Array.isArray(result.data.contact_phone_list)
            ? result.data.contact_phone_list
            : [];
          const qrList = Array.isArray(result.data.wechat_qrcode_urls)
            ? result.data.wechat_qrcode_urls
            : result.data.wechat_qrcode_url
              ? [result.data.wechat_qrcode_url]
              : [];

          setForm({
            company_name: result.data.company_name || result.data.site_name || "",
            banner_title: result.data.banner_title || result.data.bannerTitle || "",
            banner_subtitle: result.data.banner_subtitle || result.data.bannerSubtitle || "",
            slogan: result.data.slogan || "",
            contact_phone: phoneList.length > 0 ? phoneList.join("\n") : result.data.phone || "",
            contact_wechat: result.data.contact_wechat || result.data.email || "",
            about_us: result.data.about_us || result.data.seo_desc || "",
          });
          setLogoPreview(result.data.logo_url || null);
          setBannerPreview(result.data.banner_url || null);
          setWechatQrs(qrList.map((url: string) => ({ url, file: null })));
          setLogoRemoved(false);
          setBannerRemoved(false);
          setWechatRemoved(false);
        }
      } catch (err) {
        console.error("❌ 加载网站设置失败:", err);
      }
    }
    void fetchSettings();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleImageChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "logo" | "banner" | "wechat_qr"
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (type === "logo") {
      const file = files[0];
      setLogo(file);
      setLogoPreview(URL.createObjectURL(file));
      setLogoRemoved(false);
      return;
    }

    if (type === "banner") {
      const file = files[0];
      setBanner(file);
      setBannerPreview(URL.createObjectURL(file));
      setBannerRemoved(false);
      return;
    }

    const nextItems = files.map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }));

    setWechatQrs((prev) => [...prev, ...nextItems]);
    setWechatRemoved(false);
    e.target.value = "";
  };

  const handleRemoveWechat = (index: number) => {
    setWechatQrs((prev) => {
      const next = prev.filter((_, itemIndex) => itemIndex !== index);
      setWechatRemoved(next.length === 0);
      return next;
    });
  };

  const handleSubmit = async () => {
    setSaving(true);
    setMessage(null);

    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (logo) fd.append("logo", logo);
      if (banner) fd.append("banner", banner);
      wechatQrs.forEach((item) => {
        if (item.file) {
          fd.append("wechat_qr", item.file);
        } else {
          fd.append("existing_wechat_qr", item.url);
        }
      });
      if (logoRemoved) fd.append("logo_remove", "1");
      if (bannerRemoved) fd.append("banner_remove", "1");
      if (wechatRemoved) fd.append("wechat_qr_remove", "1");

      const res = await fetch("/api/admin/settings", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (res.ok) {
        setMessage("✅ 网站设置已保存！");
      } else {
        setMessage(`❌ 保存失败: ${data.message || "未知错误"}`);
      }
    } catch (err) {
      console.error(err);
      setMessage("❌ 网络错误，请稍后再试。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 px-8 py-10">
      <h1 className="text-2xl font-bold text-gray-800 mb-8">网站设置</h1>

      <div className="grid md:grid-cols-2 gap-8">
        <div className="bg-white rounded-2xl shadow-sm border p-6 space-y-5">
          <h2 className="text-lg font-semibold text-gray-700 border-b pb-2">公司信息</h2>

          <div className="space-y-3">
            <input
              name="company_name"
              placeholder="公司名称"
              value={form.company_name}
              onChange={handleChange}
              className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-400 focus:border-green-400 outline-none"
            />
            <input
              name="banner_title"
              placeholder="Banner主标题"
              value={form.banner_title}
              onChange={handleChange}
              className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-400 focus:border-green-400 outline-none"
            />
            <input
              name="banner_subtitle"
              placeholder="Banner副标题"
              value={form.banner_subtitle}
              onChange={handleChange}
              className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-400 focus:border-green-400 outline-none"
            />
            <textarea
              name="contact_phone"
              placeholder={"联系电话（支持多个，一行一个）\n13302173952\n15620702717"}
              value={form.contact_phone}
              onChange={handleChange}
              className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm h-28 resize-none focus:ring-2 focus:ring-green-400 focus:border-green-400 outline-none"
            />
            <input
              name="contact_wechat"
              placeholder="微信号"
              value={form.contact_wechat}
              onChange={handleChange}
              className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-400 focus:border-green-400 outline-none"
            />
            <textarea
              name="about_us"
              placeholder="公司简介"
              value={form.about_us}
              onChange={handleChange}
              className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm h-28 resize-none focus:ring-2 focus:ring-green-400 focus:border-green-400 outline-none"
            />
          </div>

          <button
            onClick={handleSubmit}
            disabled={saving}
            className={`w-full mt-4 py-2.5 rounded-lg text-white font-semibold transition ${
              saving
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-green-600 hover:bg-green-700"
            }`}
          >
            {saving ? "保存中..." : "💾 保存设置"}
          </button>
          <button
            type="button"
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                banner_title: "",
                banner_subtitle: "",
                slogan: "",
                about_us: "",
              }))
            }
            className="w-full mt-2 py-2.5 rounded-lg text-gray-700 font-semibold border border-gray-200 hover:bg-gray-50 transition"
          >
            🧹 清空文案（回退默认）
          </button>

          <div className="mt-3 min-h-[48px]">
            <div
              className={`mt-3 text-sm p-2 text-center rounded-lg ${
                message
                  ? message.startsWith("✅")
                    ? "bg-green-50 text-green-700 border border-green-200 opacity-100"
                    : "bg-red-50 text-red-700 border border-red-200 opacity-100"
                  : "border border-transparent opacity-0"
              } transition-opacity`}
              aria-live="polite"
            >
              {message || "状态占位"}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border p-6 text-center">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-700">上传 Logo</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                >
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLogo(null);
                    setLogoPreview(null);
                    setLogoRemoved(true);
                  }}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                >
                  删除
                </button>
              </div>
            </div>
            <label className="block border-2 border-dashed border-gray-300 rounded-xl p-6 cursor-pointer hover:border-green-400 transition">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                ref={logoInputRef}
                onChange={(e) => handleImageChange(e, "logo")}
              />
              {logoPreview ? (
                <Image
                  src={logoPreview}
                  alt="Logo Preview"
                  width={112}
                  height={112}
                  className="w-28 h-28 object-contain mx-auto rounded-xl border"
                />
              ) : (
                <p className="text-gray-500 text-sm">点击选择或拖拽上传（.png / .jpg / .webp）</p>
              )}
            </label>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border p-6 text-center">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-700">上传 Banner</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                >
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBanner(null);
                    setBannerPreview(null);
                    setBannerRemoved(true);
                  }}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                >
                  删除
                </button>
              </div>
            </div>
            <label className="block border-2 border-dashed border-gray-300 rounded-xl p-6 cursor-pointer hover:border-green-400 transition">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                ref={bannerInputRef}
                onChange={(e) => handleImageChange(e, "banner")}
              />
              {bannerPreview ? (
                <Image
                  src={bannerPreview}
                  alt="Banner Preview"
                  width={960}
                  height={144}
                  className="w-full h-36 object-cover rounded-xl border"
                />
              ) : (
                <p className="text-gray-500 text-sm">点击选择或拖拽上传（.png / .jpg / .webp）</p>
              )}
            </label>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-700">上传微信二维码</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => wechatInputRef.current?.click()}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                >
                  追加上传
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWechatQrs([]);
                    setWechatRemoved(true);
                  }}
                  className="px-3 py-1 text-xs font-semibold rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                >
                  清空全部
                </button>
              </div>
            </div>
            <label className="block border-2 border-dashed border-gray-300 rounded-xl p-6 cursor-pointer hover:border-green-400 transition">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                multiple
                className="hidden"
                ref={wechatInputRef}
                onChange={(e) => handleImageChange(e, "wechat_qr")}
              />
              {wechatQrs.length > 0 ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {wechatQrs.map((item, index) => (
                    <div
                      key={`${item.url}-${index}`}
                      className="relative rounded-xl border border-gray-200 p-2"
                    >
                      <Image
                        src={item.url}
                        alt={`微信二维码 ${index + 1}`}
                        width={144}
                        height={144}
                        className="mx-auto h-28 w-28 rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          handleRemoveWechat(index);
                        }}
                        className="mt-2 w-full rounded-lg border border-red-200 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        删除这张
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500 text-sm">
                  点击选择或拖拽上传多张二维码（.png / .jpg / .webp）
                </p>
              )}
            </label>
            <p className="mt-3 text-xs text-gray-500">前台弹窗支持左右滑动切换二维码。</p>
          </div>
        </div>
      </div>
    </main>
  );
}
