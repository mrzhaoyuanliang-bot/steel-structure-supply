// next.config.ts
import type { NextConfig } from "next";
import withPWA from "next-pwa";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  reactStrictMode: true,

  async headers() {
    return [
      {
        source: "/uploads/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/logs/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },

  async rewrites() {
    return [
      {
        source: "/logs/:path*",
        destination: "/public/logs/:path*",
      },
    ];
  },

  // ✅ 图片设置：本地 + 服务器 + 域名
  images: {
    remotePatterns: [
      // 本地开发
      { protocol: "http", hostname: "localhost", pathname: "/**" },

      // ✅ 服务器 IP（你现在是 http 访问）
      { protocol: "http", hostname: "101.200.96.110", pathname: "/**" },

      // 正式域名（含 www）
      { protocol: "https", hostname: "gangxintong.com", pathname: "/**" },
      { protocol: "https", hostname: "www.gangxintong.com", pathname: "/**" },
    ],

    // ✅ 开启 next/image 优化（本地 /public/uploads + /images）
    unoptimized: false,
    qualities: [70, 75],
  },
};

const withPWAConfig = withPWA({
  dest: "public",
  register: true,
  skipWaiting: true,
  disable: isDev,
  buildExcludes: [/middleware-manifest\.json$/],
  runtimeCaching: [
    {
      urlPattern: /^https?.*/,
      handler: "NetworkFirst",
      options: {
        cacheName: "https-calls",
        networkTimeoutSeconds: 10,
        expiration: {
          maxEntries: 150,
          maxAgeSeconds: 30 * 24 * 60 * 60,
        },
        cacheableResponse: { statuses: [0, 200] },
      },
    },
  ],
});

export default withPWAConfig(nextConfig);
