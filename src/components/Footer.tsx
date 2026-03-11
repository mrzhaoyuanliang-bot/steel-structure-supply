// src/components/Footer.tsx
"use client";

import { formatPhoneDisplay, useSiteSettings } from "@/hooks/useSiteSettings";

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const ICP = "津ICP备2025039822号-1";
  const { settings } = useSiteSettings();

  const companyName =
    settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const phones = settings?.phone_list?.length ? settings.phone_list : ["15620702717"];
  const wechatId = settings?.email || "TJ-GXT";
  const email = "info@gangxintong.com";
  const phoneDisplay = phones.map(formatPhoneDisplay).join(", ");

  return (
    <footer className="bg-gray-900 text-gray-300 pt-10 pb-6">
      <div className="max-w-7xl mx-auto px-4 text-center space-y-4">
        <p className="text-base font-medium">© {currentYear} 钢信通 | {companyName}</p>

        <p className="text-sm opacity-80">
          电话：<span className="text-yellow-400">{phoneDisplay}</span>　 微信：
          <span className="text-yellow-400">{wechatId}</span>　 邮箱：
          <span className="text-yellow-400">{email}</span>
        </p>

        <div className="text-sm text-gray-400 space-x-3">
          <span className="font-medium text-gray-300">友情链接：</span>
          <a href="#" className="hover:text-yellow-400">
            天津友发
          </a>
          <a href="#" className="hover:text-yellow-400">
            天津方管厂
          </a>
          <a href="#" className="hover:text-yellow-400">
            中国钢材信息网
          </a>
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
    </footer>
  );
}
