"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useAiContext } from "@/providers/AIContextProvider";
import { sendBehavior } from "@/utils/behavior";

/* ============================================================
   关键词解析（搜索意图识别）
============================================================ */
function parseSearchKeyword(keyword: string) {
  const obj: Record<string, string> = {};

  // 产品识别
  if (keyword.includes("方管")) obj.productType = "square_pipe";
  if (keyword.includes("镀锌方管")) obj.productType = "gi_square_pipe";
  if (keyword.includes("焊管")) obj.productType = "round_pipe";
  if (keyword.includes("镀锌管")) obj.productType = "gi_round_pipe";
  if (keyword.includes("角钢")) obj.productType = "angle";
  if (keyword.includes("槽钢")) obj.productType = "channel";
  if (keyword.includes("H型钢")) obj.productType = "h_beam";

  // 规格识别（50*50 / 50×50）
  const sizeMatch = keyword.match(/(\d+)[x\*×](\d+)/i);
  if (sizeMatch) obj.size = `${sizeMatch[1]}*${sizeMatch[2]}`;

  // 厚度识别（2.5mm）
  const tMatch = keyword.match(/(\d+(\.\d+)?)mm/);
  if (tMatch) obj.thickness = tMatch[1];

  // 厂家识别
  const knownFactories = ["丰龙", "永全", "友发", "京华", "利达"];
  knownFactories.forEach((f) => {
    if (keyword.includes(f)) obj.factory = f;
  });

  return obj;
}

export default function usePageContextWatcher() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { setContext } = useAiContext();

  const prevPathnameRef = useRef<string | null>(null);
  const enterTimestampRef = useRef<number>(Date.now());

  /* ============================================================
     行为上报
  ============================================================ */
  async function savePageBehavior(data: Record<string, unknown>) {
    try {
      await sendBehavior(data);
    } catch (err) {
      console.error("❌ 行为上报失败：", err);
    }
  }

  useEffect(() => {
    if (!pathname) return;

    const now = Date.now();

    const prevPathname = prevPathnameRef.current;

    // 进入新页面
    enterTimestampRef.current = now;
    prevPathnameRef.current = pathname;

    /* ============================================================
       构建 AI 上下文（所有页面通用）
    ============================================================ */
    const pageContext: Record<string, unknown> = {
      pathname,
      prevPathname,
      timestamp: new Date().toISOString(),
    };

    /* ============================================================
       ⭐（补丁 1）产品详情页 slug 支持不限数字
       旧：/^\/products\/(\d+)/
       新：/^\/products\/([^\/]+)$/
    ============================================================ */
    const productMatch = pathname.match(/^\/products\/([^\/]+)$/);
    if (productMatch) {
      const productId = productMatch[1]; // 保留 slug，不强制 Number

      pageContext.page = "product-detail";
      pageContext.productId = productId;
      pageContext.productSlug = productId;

      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_product",
        productId,
        productSlug: productId,
      });

      return;
    }

    /* ============================================================
       ③ 产品列表
    ============================================================ */
    if (pathname === "/products") {
      pageContext.page = "product-list";
      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_product_list",
      });
      return;
    }

    /* ============================================================
       ④ 搜索页（增强：关键词拆解）
    ============================================================ */
    const keyword = searchParams?.get("keyword");
    if (pathname.startsWith("/search") && keyword) {
      pageContext.page = "search";
      pageContext.keyword = keyword;

      const parsed = parseSearchKeyword(keyword);
      pageContext.intent = "search_product";
      pageContext.searchParsed = parsed;

      setContext(pageContext);

      savePageBehavior({ page: pathname, behavior: "search", detail: keyword });
      savePageBehavior({
        page: pathname,
        behavior: "search_intent",
        detail: JSON.stringify(parsed),
      });

      return;
    }

    /* ============================================================
       ⭐（补丁 2）新闻页完整支持
       /news
       /news/xxx
       /company-news
       /company-news/xxx
    ============================================================ */
    if (
      pathname === "/news" ||
      pathname.startsWith("/news/") ||
      pathname === "/company-news" ||
      pathname.startsWith("/company-news/")
    ) {
      pageContext.page = "news";
      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_news",
      });
      return;
    }

    /* ============================================================
       ⑥ 价格页
    ============================================================ */
    if (pathname.startsWith("/prices")) {
      pageContext.page = "prices";
      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_prices",
      });
      return;
    }

    /* ============================================================
       ⑦ 收藏页
    ============================================================ */
    if (pathname.startsWith("/favorites")) {
      pageContext.page = "favorites";
      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_favorites",
      });
      return;
    }

    /* ============================================================
       ⑧ 联系我们
    ============================================================ */
    if (pathname.startsWith("/contact")) {
      pageContext.page = "contact";
      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_contact",
      });
      return;
    }

    /* ============================================================
       ⑨ 用户中心
    ============================================================ */
    if (pathname.startsWith("/user")) {
      pageContext.page = "user";
      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_user_center",
      });
      return;
    }

    /* ============================================================
       ⑩ 登录页
    ============================================================ */
    if (pathname.startsWith("/login")) {
      pageContext.page = "login";
      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_login",
      });
      return;
    }

    /* ============================================================
       ⑪ 首页
    ============================================================ */
    if (pathname === "/") {
      pageContext.page = "home";
      setContext(pageContext);

      savePageBehavior({
        page: pathname,
        behavior: "view_home",
      });
      return;
    }

    /* ============================================================
       ⑫ 未匹配页面
    ============================================================ */
    pageContext.page = "unknown";
    setContext(pageContext);

    savePageBehavior({
      page: pathname,
      behavior: "view_unknown",
    });
  }, [pathname, searchParams, setContext]);
}
