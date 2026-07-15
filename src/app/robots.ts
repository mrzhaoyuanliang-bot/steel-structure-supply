// src/app/robots.ts
import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/api/",
        "/favorites",
        "/login",
        "/me",
        "/prices",
        "/price-reports",
        "/market",
        "/news",
        "/company-news",
        "/standards",
        "/weights",
        "/steel/",
        "/budget",
      ],
    },
    sitemap: "https://mysteelhub.com/sitemap.xml",
    host: "https://mysteelhub.com",
  };
}
