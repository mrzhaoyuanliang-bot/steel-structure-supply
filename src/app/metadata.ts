// src/app/metadata.ts

import { Metadata } from "next";

// 注意：这个文件没有 "use client" 指令，因此它是一个 Server Module。

export const rootMetadata: Metadata = {
  title: "天津市钢信通商贸有限公司 | 钢材信息与报价平台",
  description:
    "天津市钢信通商贸有限公司，提供方管、带钢、角钢、槽钢、镀锌带钢等产品实时报价与信息查询服务。",
  keywords: ["钢材报价", "带钢价格", "方管价格", "天津钢信通", "镀锌带钢"],
  themeColor: "#15803d",
  viewport: "width=device-width, initial-scale=1.0",

  // PWA/Manifest 链接
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};
