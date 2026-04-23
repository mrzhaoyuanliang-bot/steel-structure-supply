// src/components/Footer.tsx
"use client";

import { useState } from "react";
import { Mail, MessageCircle, Phone } from "lucide-react";
import PhoneSelectModal from "@/components/site/PhoneSelectModal";
import WechatQrModal from "@/components/site/WechatQrModal";
import { formatPhoneDisplay, useSiteSettings } from "@/hooks/useSiteSettings";

export default function Footer() {
  const [showPhone, setShowPhone] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const currentYear = new Date().getFullYear();
  const ICP = "津ICP备2025039822号-1";
  const { settings } = useSiteSettings();

  const companyName = settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const phones = settings?.phone_list?.length ? settings.phone_list : ["15620702717"];
  const wechatId = settings?.email || "TJ-GXT";
  const wechatQrUrls = settings?.wechat_qrcode_urls?.length
    ? settings.wechat_qrcode_urls
    : [settings?.wechat_qrcode_url || "/images/wechat_qrcode.webp"];
  const email = "info@gangxintong.com";
  const phoneDisplay = phones.map(formatPhoneDisplay).join(", ");
  const friendLinks = [
    { label: "天津友发", href: "#" },
    { label: "天津方管厂", href: "#" },
    { label: "中国钢材信息网", href: "#" },
  ];

  return (
    <footer className="bg-gray-900 text-gray-300 pt-10 pb-6">
      <div className="mx-auto max-w-7xl px-4">
        <div className="sm:hidden space-y-4 text-left">
          <div className="rounded-[28px] border border-white/8 bg-white/[0.03] px-5 py-5 shadow-[0_12px_30px_rgba(0,0,0,0.18)]">
            <div className="text-[12px] font-medium uppercase tracking-[0.24em] text-gray-500">
              Steel Xintong
            </div>
            <div className="mt-2 text-[17px] font-semibold leading-7 text-white">
              © {currentYear} <span className="text-yellow-400">钢信通</span>
            </div>
            <div className="mt-2 text-[12px] leading-6 text-gray-400">{companyName}</div>
          </div>

          <div className="rounded-[28px] border border-white/8 bg-white/[0.03] px-5 py-5 shadow-[0_12px_30px_rgba(0,0,0,0.18)]">
            <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-gray-500">
              Contact
            </div>
            <div className="mt-3 space-y-3 text-[12px] leading-6 text-gray-300">
              <div className="flex items-start gap-2.5">
                <Phone className="mt-1 h-3.5 w-3.5 shrink-0 text-gray-500" />
                <div>
                  <div className="text-gray-500">电话</div>
                  <button
                    type="button"
                    onClick={() => setShowPhone(true)}
                    className="text-left text-yellow-400 transition hover:opacity-85"
                  >
                    {phoneDisplay}
                  </button>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MessageCircle className="mt-1 h-3.5 w-3.5 shrink-0 text-gray-500" />
                <div>
                  <div className="text-gray-500">微信</div>
                  <button
                    type="button"
                    onClick={() => setShowQR(true)}
                    className="text-left transition hover:opacity-85"
                  >
                    {wechatId}
                  </button>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="mt-1 h-3.5 w-3.5 shrink-0 text-gray-500" />
                <div>
                  <div className="text-gray-500">邮箱</div>
                  <div>{email}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[28px] border border-white/8 bg-white/[0.03] px-5 py-5 shadow-[0_12px_30px_rgba(0,0,0,0.18)]">
            <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-gray-500">
              Links
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {friendLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] leading-5 text-gray-300 transition hover:border-white/20 hover:bg-white/[0.08]"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          <div className="rounded-[28px] border border-white/8 bg-white/[0.03] px-5 py-5 shadow-[0_12px_30px_rgba(0,0,0,0.18)]">
            <div className="space-y-2">
              <div className="text-[10px] leading-5 text-gray-500">备案信息</div>
              <a
                href="https://beian.miit.gov.cn/"
                target="_blank"
                rel="noopener noreferrer"
                className="block text-[11px] leading-5 text-gray-400 transition hover:text-gray-300"
              >
                {ICP}
              </a>
              <div className="text-[10px] leading-5 text-gray-600">工业和信息化部备案管理系统</div>
            </div>

            <div className="mt-4 space-y-2 border-t border-white/8 pt-4">
              <div className="text-[10px] leading-5 text-gray-500">设计与运营</div>
              <div className="text-[11px] leading-5 text-gray-400">
                网站设计与运营：<span className="text-yellow-400">Steel Xintong</span>
              </div>
              <div className="text-[10px] leading-5 text-gray-600">版权所有，转载请注明来源。</div>
            </div>
          </div>
        </div>

        <div className="hidden text-center space-y-4 sm:block">
          <p className="text-base font-medium">
            © {currentYear} 钢信通 | {companyName}
          </p>

          <p className="text-sm opacity-80">
            电话：
            <button
              type="button"
              onClick={() => setShowPhone(true)}
              className="text-yellow-400 transition hover:opacity-85"
            >
              {phoneDisplay}
            </button>
            　 微信：
            <button
              type="button"
              onClick={() => setShowQR(true)}
              className="transition hover:opacity-85"
            >
              {wechatId}
            </button>
            　 邮箱：
            <span>{email}</span>
          </p>

          <div className="text-sm text-gray-400 space-x-3">
            <span className="font-medium text-gray-300">友情链接：</span>
            {friendLinks.map((link) => (
              <a key={link.label} href={link.href} className="hover:text-yellow-400">
                {link.label}
              </a>
            ))}
          </div>

          <p className="text-xs text-gray-500">
            <a
              href="https://beian.miit.gov.cn/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-yellow-400"
            >
              {ICP}
            </a>
            <span className="mx-2 text-gray-700">|</span>
            <span>工业和信息化部备案管理系统</span>
          </p>

          <p className="text-xs text-gray-600">
            网站设计与运营：<span className="text-yellow-400">Steel Xintong</span>
            ，版权所有，转载请注明来源。
          </p>
        </div>
      </div>

      <PhoneSelectModal
        isOpen={showPhone}
        onClose={() => setShowPhone(false)}
        phones={phones}
        companyName={companyName}
      />

      <WechatQrModal isOpen={showQR} onClose={() => setShowQR(false)} urls={wechatQrUrls} />
    </footer>
  );
}
