"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

type FormState = {
  company_name: string;
  company_name_en: string;
  banner_title: string;
  banner_subtitle: string;
  slogan: string;
  contact_phone: string;
  contact_wechat: string;
  about_us: string;
  seo_title: string;
  seo_keywords: string;
  address: string;
  icp: string;
};

type WechatPreviewItem = {
  url: string;
  file: File | null;
};

type UploadType = "logo" | "banner" | "wechat_qr";

type SettingsData = Record<string, unknown>;

type SettingsResponse = {
  ok?: boolean;
  data?: SettingsData;
  message?: string;
  msg?: string;
  error?: string;
};

const EMPTY_FORM: FormState = {
  company_name: "",
  company_name_en: "",
  banner_title: "",
  banner_subtitle: "",
  slogan: "",
  contact_phone: "",
  contact_wechat: "",
  about_us: "",
  seo_title: "",
  seo_keywords: "",
  address: "",
  icp: "",
};

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
const MAX_UPLOAD_SIZE: Record<UploadType, number> = {
  logo: 2 * 1024 * 1024,
  banner: 5 * 1024 * 1024,
  wechat_qr: 2 * 1024 * 1024,
};
const uploadCardButtonClass =
  "inline-flex h-8 items-center justify-center whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400";
const uploadCardHeaderClass =
  "mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between";

function getUploadLabel(type: UploadType) {
  if (type === "logo") return "Logo";
  if (type === "banner") return "Banner";
  return "微信二维码";
}

function validateImageFile(file: File, type: UploadType) {
  const maxSize = MAX_UPLOAD_SIZE[type];
  const isAllowedType = ALLOWED_IMAGE_TYPES.has(file.type);
  const isAllowedExtension = ALLOWED_IMAGE_EXTENSIONS.test(file.name);

  if (!isAllowedType || !isAllowedExtension) {
    return `${getUploadLabel(type)} 仅支持 png / jpg / webp 图片。`;
  }

  if (file.size > maxSize) {
    return `${getUploadLabel(type)} 文件不能超过 ${Math.round(maxSize / 1024 / 1024)}MB。`;
  }

  return null;
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asStringList(value: unknown) {
  return Array.isArray(value)
    ? value.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-xs leading-5 text-gray-500">{children}</p>;
}

function PendingBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
      未保存
    </span>
  );
}

function formatUpdatedAt(value: string | null) {
  if (!value) return "暂无保存记录";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "暂无保存记录";

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export default function AdminSettingsPage() {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [logo, setLogo] = useState<File | null>(null);
  const [banner, setBanner] = useState<File | null>(null);
  const [wechatQrs, setWechatQrs] = useState<WechatPreviewItem[]>([]);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [bannerRemoved, setBannerRemoved] = useState(false);
  const [wechatRemoved, setWechatRemoved] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const wechatInputRef = useRef<HTMLInputElement>(null);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      const result = (await res.json()) as SettingsResponse;
      if (!res.ok || !result.ok) {
        throw new Error(result.error || result.message || result.msg || "加载网站设置失败");
      }

      if (result.data) {
        const data = result.data;
        const phoneList = asStringList(data.contact_phone_list);
        const qrList = asStringList(data.wechat_qrcode_urls);
        const fallbackQrUrl = asString(data.wechat_qrcode_url);
        const wechatQrUrls = qrList.length > 0 ? qrList : fallbackQrUrl ? [fallbackQrUrl] : [];

        setForm({
          company_name: asString(data.company_name) || asString(data.site_name),
          company_name_en: asString(data.company_name_en) || asString(data.site_name_en),
          banner_title: asString(data.banner_title) || asString(data.bannerTitle),
          banner_subtitle: asString(data.banner_subtitle) || asString(data.bannerSubtitle),
          slogan: asString(data.slogan),
          contact_phone:
            phoneList.length > 0 ? phoneList.join("\n") : asString(data.phone),
          contact_wechat: asString(data.contact_wechat) || asString(data.email),
          about_us: asString(data.about_us) || asString(data.seo_desc),
          seo_title: asString(data.seo_title),
          seo_keywords: asString(data.seo_keywords),
          address: asString(data.address),
          icp: asString(data.icp),
        });
        setLogo(null);
        setBanner(null);
        setLogoPreview(asString(data.logo_url) || null);
        setBannerPreview(asString(data.banner_url) || null);
        setWechatQrs(wechatQrUrls.map((url) => ({ url, file: null })));
        setLogoRemoved(false);
        setBannerRemoved(false);
        setWechatRemoved(false);
        setUpdatedAt(asString(data.updatedAt));
        setDirty(false);
      }
    } catch (err) {
      console.error("❌ 加载网站设置失败:", err);
      const nextMessage = err instanceof Error ? err.message : "加载网站设置失败，请刷新后重试。";
      setLoadError(nextMessage);
      setMessage(`❌ ${nextMessage}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setDirty(true);
  };

  const handleImageChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "logo" | "banner" | "wechat_qr"
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const invalidMessage = files.map((file) => validateImageFile(file, type)).find(Boolean);
    if (invalidMessage) {
      setMessage(`❌ ${invalidMessage}`);
      e.target.value = "";
      return;
    }

    if (type === "logo") {
      const file = files[0];
      setLogo(file);
      setLogoPreview(URL.createObjectURL(file));
      setLogoRemoved(false);
      setDirty(true);
      return;
    }

    if (type === "banner") {
      const file = files[0];
      setBanner(file);
      setBannerPreview(URL.createObjectURL(file));
      setBannerRemoved(false);
      setDirty(true);
      return;
    }

    const nextItems = files.map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }));

    setWechatQrs((prev) => [...prev, ...nextItems]);
    setWechatRemoved(false);
    setDirty(true);
    e.target.value = "";
  };

  const handleRemoveWechat = (index: number) => {
    setWechatQrs((prev) => {
      const next = prev.filter((_, itemIndex) => itemIndex !== index);
      setWechatRemoved(next.length === 0);
      setDirty(true);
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
        await fetchSettings();
      } else {
        setMessage(`❌ 保存失败: ${data.error || data.message || data.msg || "未知错误"}`);
      }
    } catch (err) {
      console.error(err);
      setMessage("❌ 网络错误，请稍后再试。");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:px-8 sm:py-10">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">网站设置</h1>
          <p className="mt-2 text-sm text-gray-500">
            管理首页展示文案、联系方式和前台 Logo / Banner / 微信二维码。
          </p>
          <p className="mt-1 text-xs text-gray-400">最后保存：{formatUpdatedAt(updatedAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-gray-200 bg-white px-3 py-1 font-semibold text-gray-600 hover:bg-gray-50"
          >
            查看首页
          </a>
          <a
            href="/contact"
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-gray-200 bg-white px-3 py-1 font-semibold text-gray-600 hover:bg-gray-50"
          >
            查看联系页
          </a>
          {loading ? (
            <span className="rounded-full border border-gray-200 bg-white px-3 py-1 font-semibold text-gray-500">
              加载中
            </span>
          ) : dirty ? (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-semibold text-amber-700">
              有未保存修改
            </span>
          ) : (
            <span className="rounded-full border border-green-200 bg-green-50 px-3 py-1 font-semibold text-green-700">
              已同步
            </span>
          )}
        </div>
      </div>

      <div className="sticky top-0 z-20 mb-6 rounded-2xl border border-gray-200 bg-white/95 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <div className="font-semibold text-gray-800">
              {dirty ? "有修改尚未保存" : "设置已同步"}
            </div>
            <div className="mt-0.5 text-xs text-gray-500">
              上传、删除和文案修改都需要保存后才会同步到前台。
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving || loading}
              className={`h-10 flex-1 rounded-lg px-5 text-sm font-semibold text-white transition sm:flex-none ${
                saving || loading
                  ? "bg-gray-400 cursor-not-allowed"
                  : dirty
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-green-500 hover:bg-green-600"
              }`}
            >
              {saving ? "保存中..." : "保存设置"}
            </button>
            <button
              type="button"
              onClick={() => void fetchSettings()}
              disabled={saving || loading || !dirty}
              className="h-10 rounded-lg border border-gray-200 px-4 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400"
            >
              放弃修改
            </button>
          </div>
        </div>
      </div>

      {loadError ? (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void fetchSettings()}
            className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            重新加载
          </button>
        </div>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2 md:gap-8">
        <div className="bg-white rounded-2xl shadow-sm border p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between border-b pb-2">
            <h2 className="text-lg font-semibold text-gray-700">公司信息</h2>
            <PendingBadge show={dirty} />
          </div>

          <div className="space-y-3">
            <div>
              <input
                name="company_name"
                placeholder="公司名称"
                value={form.company_name}
                onChange={handleChange}
                disabled={loading || saving}
                className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
              />
              <FieldHint>用于前台导航、联系我们、页脚和默认首页标题。</FieldHint>
            </div>
            <div>
              <input
                name="company_name_en"
                placeholder="英文公司名称"
                value={form.company_name_en}
                onChange={handleChange}
                disabled={loading || saving}
                className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
              />
              <FieldHint>用于联系页和品牌英文名展示；留空时前台使用默认英文名。</FieldHint>
            </div>
            <div>
              <input
                name="banner_title"
                placeholder="Banner主标题"
                value={form.banner_title}
                onChange={handleChange}
                disabled={loading || saving}
                className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
              />
              <FieldHint>展示在首页首屏主标题；留空时前台会回退默认文案。</FieldHint>
            </div>
            <div>
              <input
                name="banner_subtitle"
                placeholder="Banner副标题"
                value={form.banner_subtitle}
                onChange={handleChange}
                disabled={loading || saving}
                className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
              />
              <FieldHint>展示在首页首屏主标题下方，建议控制在一行内。</FieldHint>
            </div>
            <div>
              <textarea
                name="contact_phone"
                placeholder={"联系电话（支持多个，一行一个）\n13302173952\n15620702717"}
                value={form.contact_phone}
                onChange={handleChange}
                disabled={loading || saving}
                className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm h-28 resize-none outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
              />
              <FieldHint>前台电话弹窗会按行展示多个号码，第一行作为主要电话。</FieldHint>
            </div>
            <div>
              <input
                name="contact_wechat"
                placeholder="微信号"
                value={form.contact_wechat}
                onChange={handleChange}
                disabled={loading || saving}
                className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
              />
              <FieldHint>展示在页脚和联系入口，二维码图片在右侧单独上传。</FieldHint>
            </div>
            <div>
              <textarea
                name="about_us"
                placeholder="公司简介"
                value={form.about_us}
                onChange={handleChange}
                disabled={loading || saving}
                className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm h-28 resize-none outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
              />
              <FieldHint>用于关于我们和默认描述文案，建议 80-160 字。</FieldHint>
            </div>
            <div className="border-t border-gray-100 pt-3">
              <div className="mb-3 text-sm font-semibold text-gray-700">SEO 与备案</div>
              <div className="space-y-3">
                <div>
                  <input
                    name="seo_title"
                    placeholder="SEO 标题"
                    value={form.seo_title}
                    onChange={handleChange}
                    disabled={loading || saving}
                    className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
                  />
                  <FieldHint>用于首页标题候选；留空时使用 Banner 标题或公司名称。</FieldHint>
                </div>
                <div>
                  <textarea
                    name="seo_keywords"
                    placeholder="SEO 关键词（用逗号分隔）"
                    value={form.seo_keywords}
                    onChange={handleChange}
                    disabled={loading || saving}
                    className="h-20 w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
                  />
                  <FieldHint>用于首页关键词元信息，建议 5-10 个核心词。</FieldHint>
                </div>
                <div>
                  <input
                    name="address"
                    placeholder="公司地址"
                    value={form.address}
                    onChange={handleChange}
                    disabled={loading || saving}
                    className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
                  />
                  <FieldHint>用于首页结构化数据和后续联系页地址统一。</FieldHint>
                </div>
                <div>
                  <input
                    name="icp"
                    placeholder="ICP备案号"
                    value={form.icp}
                    onChange={handleChange}
                    disabled={loading || saving}
                    className="w-full border-gray-300 border rounded-lg px-3 py-2 text-sm outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400 disabled:bg-gray-50 disabled:text-gray-400"
                  />
                  <FieldHint>用于后续页脚备案号统一；当前页脚仍保留既有硬编码展示。</FieldHint>
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={handleSubmit}
            disabled={saving || loading}
            className={`w-full mt-4 py-2.5 rounded-lg text-white font-semibold transition ${
              saving || loading
                ? "bg-gray-400 cursor-not-allowed"
                : dirty
                  ? "bg-green-600 hover:bg-green-700"
                  : "bg-green-500 hover:bg-green-600"
            }`}
          >
            {saving ? "保存中..." : dirty ? "💾 保存设置" : "保存设置"}
          </button>
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => {
              setForm((prev) => ({
                ...prev,
                banner_title: "",
                banner_subtitle: "",
                slogan: "",
                about_us: "",
              }));
              setDirty(true);
            }}
            className="w-full mt-2 py-2.5 rounded-lg text-gray-700 font-semibold border border-gray-200 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400"
          >
            🧹 清空文案（回退默认）
          </button>

          {message ? (
            <div className="mt-3 min-h-[48px]">
              <div
                className={`mt-3 rounded-lg p-2 text-center text-sm ${
                  message.startsWith("✅")
                    ? "border border-green-200 bg-green-50 text-green-700"
                    : "border border-red-200 bg-red-50 text-red-700"
                }`}
                aria-live="polite"
              >
                {message}
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border p-4 text-center sm:p-6">
            <div className={uploadCardHeaderClass}>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-gray-700">上传 Logo</h2>
                  <PendingBadge show={logoRemoved || Boolean(logo)} />
                </div>
                <p className="mt-1 text-xs text-gray-500">建议透明 PNG/WebP，正方形，2MB 内。</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={loading || saving}
                  className={`${uploadCardButtonClass} border-gray-200 text-gray-600 hover:bg-gray-50`}
                >
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLogo(null);
                    setLogoPreview(null);
                    setLogoRemoved(true);
                    setDirty(true);
                  }}
                  disabled={loading || saving}
                  className={`${uploadCardButtonClass} border-red-200 text-red-600 hover:bg-red-50`}
                >
                  删除
                </button>
              </div>
            </div>
            <label className="block border-2 border-dashed border-gray-300 rounded-xl p-5 cursor-pointer hover:border-green-400 transition sm:p-6">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                ref={logoInputRef}
                disabled={loading || saving}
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
                <p className="text-gray-500 text-sm">
                  <span className="sm:hidden">点击选择图片（.png / .jpg / .webp）</span>
                  <span className="hidden sm:inline">点击选择或拖拽上传（.png / .jpg / .webp）</span>
                </p>
              )}
            </label>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border p-4 text-center sm:p-6">
            <div className={uploadCardHeaderClass}>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-gray-700">上传 Banner</h2>
                  <PendingBadge show={bannerRemoved || Boolean(banner)} />
                </div>
                <p className="mt-1 text-xs text-gray-500">建议 1920x600 或 1920x720，5MB 内。</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={loading || saving}
                  className={`${uploadCardButtonClass} border-gray-200 text-gray-600 hover:bg-gray-50`}
                >
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBanner(null);
                    setBannerPreview(null);
                    setBannerRemoved(true);
                    setDirty(true);
                  }}
                  disabled={loading || saving}
                  className={`${uploadCardButtonClass} border-red-200 text-red-600 hover:bg-red-50`}
                >
                  删除
                </button>
              </div>
            </div>
            <label className="block border-2 border-dashed border-gray-300 rounded-xl p-5 cursor-pointer hover:border-green-400 transition sm:p-6">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                ref={bannerInputRef}
                disabled={loading || saving}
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
                <p className="text-gray-500 text-sm">
                  <span className="sm:hidden">点击选择图片（.png / .jpg / .webp）</span>
                  <span className="hidden sm:inline">点击选择或拖拽上传（.png / .jpg / .webp）</span>
                </p>
              )}
            </label>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border p-4 sm:p-6">
            <div className={uploadCardHeaderClass}>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-gray-700">上传微信二维码</h2>
                  <PendingBadge show={wechatRemoved || wechatQrs.some((item) => item.file)} />
                </div>
                <p className="mt-1 text-xs text-gray-500">建议 800x800 正方图，单张 2MB 内。</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => wechatInputRef.current?.click()}
                  disabled={loading || saving}
                  className={`${uploadCardButtonClass} border-gray-200 text-gray-600 hover:bg-gray-50`}
                >
                  追加上传
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWechatQrs([]);
                    setWechatRemoved(true);
                    setDirty(true);
                  }}
                  disabled={loading || saving}
                  className={`${uploadCardButtonClass} border-red-200 text-red-600 hover:bg-red-50`}
                >
                  清空全部
                </button>
              </div>
            </div>
            <label className="block border-2 border-dashed border-gray-300 rounded-xl p-5 cursor-pointer hover:border-green-400 transition sm:p-6">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                multiple
                className="hidden"
                ref={wechatInputRef}
                disabled={loading || saving}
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
                  <span className="sm:hidden">点击选择多张二维码（.png / .jpg / .webp）</span>
                  <span className="hidden sm:inline">
                    点击选择或拖拽上传多张二维码（.png / .jpg / .webp）
                  </span>
                </p>
              )}
            </label>
            <p className="mt-3 text-xs text-gray-500">
              前台弹窗支持左右滑动切换二维码；删除或清空后需要点击“保存设置”才会生效。
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
