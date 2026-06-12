"use client";

import { useState } from "react";
import Image from "next/image";
import { Phone, MapPin, MessageCircle, ChevronRight, Sparkles } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import PwaInstallCard from "@/components/site/PwaInstallCard";
import PhoneSelectModal from "@/components/site/PhoneSelectModal";
import WechatQrModal from "@/components/site/WechatQrModal";

/* =============================
   📍 联系我们 主页面（链接逻辑与详情页一致）
============================= */
export default function ContactPage() {
  const { settings } = useSiteSettings();
  const officeAddress = "天津市静海区大邱庄镇科技大道6号";
  const officeAddressNote = "可接待看货";

  // ✅ 与详情页一致：微信二维码弹窗 / 电话弹窗
  const [showQR, setShowQR] = useState(false);
  const [showPhone, setShowPhone] = useState(false);

  const companyName = settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const companyNameEn =
    settings?.company_name_en ||
    settings?.site_name_en ||
    "Tianjin Steel Xintong Trading Co., Ltd.";
  const logoSrc = settings?.logo_url || "/logo.png";
  const wechatQrUrls = settings?.wechat_qrcode_urls?.length
    ? settings.wechat_qrcode_urls
    : [settings?.wechat_qrcode_url || "/images/wechat_qrcode.webp"];
  const phoneList = settings?.phone_list?.length ? settings.phone_list : ["15620702717"];
  const primaryPhone = phoneList[0];

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-green-50 pb-20">
      {/* ======= 顶部信息卡片 ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 pt-4 sm:pt-8">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-5 py-5 sm:px-8 sm:py-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-center gap-3 sm:gap-5 text-center sm:text-left">
            <Image
              src={logoSrc}
              alt="logo"
              width={64}
              height={64}
              className="mx-auto h-12 w-12 shrink-0 opacity-90 sm:mx-0 sm:h-16 sm:w-16"
            />
            <div className="min-w-0 max-w-full leading-tight">
              <h1 className="whitespace-nowrap text-[clamp(1.15rem,5.8vw,1.5rem)] font-bold text-gray-900">
                {companyName}
              </h1>
              <p className="mt-1 whitespace-nowrap text-[clamp(0.68rem,3.25vw,0.875rem)] text-gray-500">
                {companyNameEn}
              </p>
              <p className="mt-2 text-sm text-gray-500">
                专注带钢 · 管材 · 型材 · 镀锌 · 十年服务经验
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5 sm:mt-4 sm:gap-2 sm:justify-start">
                {["现货资源", "支持对公", "可开票", "三地报价"].map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-green-100 bg-green-50 px-3 py-1 text-xs font-medium text-green-700"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======= 服务承诺 ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 mt-4 sm:mt-6">
        <div className="rounded-xl border border-green-200 bg-green-50 text-green-700 px-4 py-3 flex items-start gap-2 sm:px-6 sm:py-4 sm:items-center">
          <Sparkles size={18} className="mt-0.5 shrink-0 sm:mt-0" />
          <span className="text-xs leading-6 sm:text-sm">
            我们承诺：极速查价 · 实时报价 · 覆盖天津 / 唐山 / 山东 · 24 小时服务不掉线
          </span>
        </div>
      </section>

      {/* ======= 联系方式 ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 mt-6 space-y-5 sm:mt-8 sm:space-y-6">
        <ContactItem
          icon={<Phone size={22} />}
          title="电话咨询"
          desc={`紧急查价可直接电话联系：${primaryPhone}`}
          actionText="立即拨打"
          onClick={() => setShowPhone(true)}
        />

        <ContactItem
          icon={<MessageCircle size={22} />}
          title="微信咨询"
          desc="可发送价单图片，获取厂家对比与实时报价"
          actionText="扫码加微信"
          onClick={() => setShowQR(true)} // ✅ 详情页同款：弹窗二维码
        />

        <AddressContactItem
          icon={<MapPin size={22} />}
          title="办公地址"
          desc={officeAddress}
          note={officeAddressNote}
        />

        <PwaInstallCard
          className="w-full rounded-xl border border-green-100 bg-green-50/45 p-4 text-left transition hover:border-green-200 hover:bg-green-50/70 sm:p-5"
          title="安装应用，接收价格提醒"
          desc="经常查价或看收藏价格时，可安装到桌面快速打开。"
        />
      </section>

      {/* ======= ✅ 电话弹窗（与详情页一致） ======= */}
      <PhoneSelectModal
        isOpen={showPhone}
        onClose={() => setShowPhone(false)}
        phones={phoneList}
        companyName={companyName}
      />

      <WechatQrModal isOpen={showQR} onClose={() => setShowQR(false)} urls={wechatQrUrls} />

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
      className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col gap-3 hover:border-green-400 hover:shadow-md transition sm:flex-row sm:items-center sm:justify-between sm:p-6"
      onClick={onClick}
    >
      <div className="flex min-w-0 items-start gap-4">
        <div className="w-11 h-11 shrink-0 rounded-full bg-green-50 flex items-center justify-center text-green-600 sm:h-12 sm:w-12">
          {icon}
        </div>
        <div className="min-w-0 text-left">
          <p className="font-semibold text-gray-800">{title}</p>
          <p className="text-sm text-gray-500 leading-6">{desc}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center self-end text-green-600 font-medium text-sm sm:ml-4 sm:self-auto">
        {actionText}
        <ChevronRight size={18} className="ml-1" />
      </div>
    </button>
  );
}

function AddressContactItem({
  icon,
  title,
  desc,
  note,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  note?: string;
}) {
  return (
    <div className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center text-green-600">
          {icon}
        </div>
        <div className="text-left">
          <p className="font-semibold text-gray-800">{title}</p>
          <p className="text-sm font-medium text-gray-700 leading-6">
            <span>{desc}</span>
            {note ? (
              <>
                <span className="ml-2 hidden text-gray-500 sm:inline">{note}</span>
                <span className="block text-gray-500 sm:hidden">{note}</span>
              </>
            ) : null}
          </p>
        </div>
      </div>
    </div>
  );
}
