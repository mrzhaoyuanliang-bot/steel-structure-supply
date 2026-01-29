"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Phone, MapPin, MessageCircle, ChevronRight, Upload, Sparkles } from "lucide-react";
import Modal from "@/components/product-detail/Modal";
import { useSiteSettings } from "@/hooks/useSiteSettings";

/* =============================
   📍 联系我们 主页面（链接逻辑与详情页一致）
============================= */
export default function ContactPage() {
  const [isMobile, setIsMobile] = useState(false);
  const { settings } = useSiteSettings();

  // ✅ 与详情页一致：微信二维码弹窗 / 电话弹窗
  const [showQR, setShowQR] = useState(false);
  const [showPhone, setShowPhone] = useState(false);

  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [form, setForm] = useState({
    phone: "",
    message: "",
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsMobile(/Mobi|Android|iPhone/i.test(navigator.userAgent));
  }, []);

  const companyName =
    settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const companyNameEn =
    settings?.company_name_en ||
    settings?.site_name_en ||
    "Tianjin Steel Xintong Trading Co., Ltd.";
  const logoSrc = settings?.logo_url || "/images/logo.webp";
  const wechatQrSrc = settings?.wechat_qrcode_url || "/images/wechat_qrcode.webp";
  const phoneRaw = settings?.phone || "15620702717";
  const phoneTel = phoneRaw.replace(/\s+/g, "");

  const onFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setUploadPreview(URL.createObjectURL(file));
  };

  const onSubmit = async () => {
    if (!form.phone) return alert("请填写手机号");
    alert("需求已提交，我们会尽快联系你！");
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-green-50 pb-20">
      {/* ======= 顶部信息卡片 ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 pt-10">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-6 sm:px-8 py-8 sm:py-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-center gap-4 sm:gap-5 text-center sm:text-left">
            <Image
              src={logoSrc}
              alt="logo"
              width={64}
              height={64}
              className="opacity-90 shrink-0 mx-auto sm:mx-0"
            />
            <div className="leading-tight">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
                {companyName}
              </h1>
              <p className="text-sm text-gray-500 mt-1">{companyNameEn}</p>
              <p className="text-sm text-gray-500 mt-2">
                专注带钢 · 管材 · 型材 · 镀锌 · 十年服务经验
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ======= 服务承诺 ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 mt-6">
        <div className="rounded-xl border border-green-200 bg-green-50 text-green-700 px-6 py-4 flex items-center gap-2">
          <Sparkles size={18} />
          <span className="text-sm">
            我们承诺：极速查价 · 实时报价 · 覆盖天津 / 唐山 / 山东 · 24 小时服务不掉线
          </span>
        </div>
      </section>

      {/* ======= 联系方式 ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 mt-8 space-y-6">
        <ContactItem
          icon={<Phone size={22} />}
          title="电话咨询"
          desc="紧急查价可直接电话联系"
          actionText="立即拨打"
          onClick={() => {
            // ✅ 详情页同款：移动端直拨；桌面端弹窗
            if (isMobile) window.location.href = `tel:${phoneTel}`;
            else setShowPhone(true);
          }}
        />

        <ContactItem
          icon={<MessageCircle size={22} />}
          title="微信咨询"
          desc="可发送价单图片，获取厂家对比与实时报价"
          actionText="查看二维码"
          onClick={() => setShowQR(true)} // ✅ 详情页同款：弹窗二维码
        />

        <ContactItem
          icon={<MapPin size={22} />}
          title="办公地址"
          desc="天津 · 大邱庄钢铁产业带（可接待看货）"
          actionText="打开导航"
          onClick={() =>
            window.open(
              "https://map.baidu.com/search/%E5%A4%A7%E9%82%B1%E5%BA%84%E9%92%A2%E9%93%81%E4%BA%A7%E4%B8%9A%E5%B8%A6",
              "_blank"
            )
          }
        />
      </section>

      {/* ======= 在线咨询表单（企业官网标配） ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 mt-10">
        <h2 className="text-lg font-semibold text-gray-800 mb-3">在线咨询 / 查价请求</h2>

        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
          <div className="space-y-4">
            <input
              type="text"
              placeholder="请输入您的手机号（必填）"
              className="w-full border rounded-lg px-4 py-3 text-sm outline-green-400"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />

            <textarea
              placeholder="您的需求（例如：295*2.5 热卷，含税与不含税价格）"
              className="w-full border rounded-lg px-4 py-3 text-sm outline-green-400 min-h-[120px]"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
            />

            <label className="flex items-center justify-between border rounded-lg px-4 py-3 cursor-pointer hover:border-green-400">
              <div className="flex items-center gap-2 text-gray-600">
                <Upload size={18} />
                <span className="text-sm">上传价单照片（可选）</span>
              </div>
              <input hidden type="file" accept="image/*" onChange={onFileSelect} />
            </label>

            {uploadPreview && (
              <Image
                src={uploadPreview}
                alt="preview"
                width={400}
                height={400}
                className="w-40 rounded-lg mt-2 shadow-sm border"
              />
            )}

            <button
              onClick={onSubmit}
              className="w-full bg-green-600 hover:bg-green-700 text-white py-3 rounded-lg text-sm font-medium"
            >
              提交查价请求
            </button>
          </div>
        </div>
      </section>

      {/* ======= ✅ 电话弹窗（与详情页一致） ======= */}
      <Modal isOpen={showPhone} onClose={() => setShowPhone(false)}>
        <div className="bg-amber-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-amber-100">
          <Phone size={32} className="text-amber-500" />
        </div>
        <p className="text-gray-900 text-2xl font-bold font-mono tracking-tight">
          {phoneRaw}
        </p>
        <p className="text-gray-500 text-xs mt-2 font-medium">{companyName}</p>
        <a
          href={`tel:${phoneTel}`}
          className="mt-6 block w-full bg-amber-500 text-white py-3 rounded-xl font-bold hover:bg-amber-600 transition shadow-lg shadow-amber-200"
        >
          立即呼叫
        </a>
      </Modal>

      {/* ======= ✅ 微信弹窗（与详情页一致） ======= */}
      <Modal isOpen={showQR} onClose={() => setShowQR(false)}>
        <div className="p-2 border border-gray-100 rounded-xl inline-block bg-white shadow-sm">
          <Image
            src={wechatQrSrc}
            alt="微信二维码"
            width={200}
            height={200}
            className="rounded-lg"
          />
        </div>
        <p className="text-gray-800 font-bold mt-4 text-lg">扫码添加业务经理</p>
      </Modal>

      {/* ======= AI 智能助手（悬浮按钮） ======= */}
      <button
        className="fixed bottom-6 right-6 w-12 h-12 bg-green-600 text-white rounded-full shadow-lg flex items-center justify-center hover:bg-green-700"
        onClick={() => alert("AI 智能助手：我可以帮你查价、解释规格、生成报价单…")}
      >
        🤖
      </button>

      <footer className="mt-16 text-center text-xs text-gray-400">
        © {new Date().getFullYear()} {companyName} · AI 智能销售系统
      </footer>
    </main>
  );
}

/* =============================
   📌 可复用组件：联系方式项目
============================= */
function ContactItem({
  icon,
  title,
  desc,
  actionText,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  actionText: string;
  onClick: () => void;
}) {
  return (
    <button
      className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-6 flex items-center justify-between hover:border-green-400 hover:shadow-md transition"
      onClick={onClick}
    >
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center text-green-600">
          {icon}
        </div>
        <div className="text-left">
          <p className="font-semibold text-gray-800">{title}</p>
          <p className="text-sm text-gray-500">{desc}</p>
        </div>
      </div>

      <div className="flex items-center text-green-600 font-medium text-sm">
        {actionText}
        <ChevronRight size={18} className="ml-1" />
      </div>
    </button>
  );
}
