"use client";

export default function useFavoriteBehavior() {
  async function trackFavorite(productId: number, name: string, spec: string) {
    try {
      const { sendBehavior } = await import("@/utils/behavior");
      await sendBehavior({
        page: window.location.pathname,
        behavior: "favorite",
        productId,
        productName: name,
        specification: spec,
        sourceUrl: document.referrer || "",
      });
    } catch (err) {
      console.error("❌ 收藏行为上报失败:", err);
    }
  }

  return { trackFavorite };
}
