// next.config.ts
import type { NextConfig } from "next";
import withPWA from "next-pwa";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: {},

  async headers() {
    return [
      {
        source: "/admin",
        headers: [{ key: "Cache-Control", value: "no-store, no-cache, must-revalidate" }],
      },
      {
        source: "/admin/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, no-cache, must-revalidate" }],
      },
      {
        source: "/uploads/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/home-doc-previews/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/icons/:path*",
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

  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.gangxintong.com" }],
        destination: "https://gangxintong.com/:path*",
        permanent: true,
      },
    ];
  },

  async rewrites() {
    const rules = [
      {
        source: "/logs/:path*",
        destination: "/public/logs/:path*",
      },
    ];

    const proxyOrigin = process.env.NEXT_PUBLIC_PROXY_ORIGIN || "";
    if (isDev && proxyOrigin) {
      const base = proxyOrigin.replace(/\/+$/, "");
      rules.unshift(
        {
          source: "/api/:path*",
          destination: `${base}/api/:path*`,
        },
        {
          source: "/uploads/:path*",
          destination: `${base}/uploads/:path*`,
        }
      );
    }

    return rules;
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

    // ✅ 关闭 next/image 优化：避免 uploads 新图被优化器缓存导致需重启
    unoptimized: true,
    qualities: [70, 75],
  },
};

const withPWAConfig = withPWA({
  dest: "public",
  register: true,
  skipWaiting: false,
  disable: isDev,
  buildExcludes: [/middleware-manifest\.json$/],
  runtimeCaching: [
    {
      urlPattern: ({ url }) =>
        url.pathname.startsWith("/_next/") ||
        url.pathname.startsWith("/admin") ||
        url.pathname.startsWith("/api/"),
      handler: "NetworkOnly",
      options: {
        cacheName: "network-only-routes",
      },
    },
    {
      urlPattern: ({ url, request }) =>
        request.method === "GET" &&
        /^https?:$/.test(url.protocol) &&
        !url.pathname.startsWith("/_next/") &&
        !url.pathname.startsWith("/admin") &&
        !url.pathname.startsWith("/api/"),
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
