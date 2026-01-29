"use client";

export default function useProductClickTracker() {
  async function trackProductClick(productId: number, detail = "") {
    try {
      const { sendBehavior } = await import("@/utils/behavior");
      await sendBehavior({
        page: `/products/${productId}`,
        behavior: "click_product",
        productId,
        detail,
      });
    } catch (err) {
      console.error("❌ 产品点击上报失败:", err);
    }
  }

  return { trackProductClick };
}
