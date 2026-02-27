// next-pwa.config.js
import withPWA from "next-pwa";

const pwaConfig = withPWA({
  dest: "public", // ✅ service worker 输出路径
  register: true, // ✅ 自动注册 service worker
  skipWaiting: true, // ✅ 立即启用新 SW
  disable: process.env.NODE_ENV === "development", // ✅ 开发模式下关闭缓存
});

export default pwaConfig({
  reactStrictMode: true,
  images: {
    domains: ["localhost"], // 根据你网站部署域名可加上 www.gangxintong.com
  },
});
