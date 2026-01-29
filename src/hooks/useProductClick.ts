"use client";

export default function useProductClick() {
  async function trackProductClick({
    productId,
    productName,
    spec,
    galleryIndex = null,
    sourcePage = "product-list",
  }: {
    productId: number;
    productName?: string;
    spec?: string;
    galleryIndex?: number | null;
    sourcePage?: string;
  }) {
    try {
      const { sendBehavior } = await import("@/utils/behavior");
      await sendBehavior({
        behavior: "click_product",
        page: sourcePage,
        productId,
        productName,
        spec,
        galleryIndex,
      });
    } catch (err) {
      console.error("❌ 点击行为上报失败:", err);
    }
  }

  return { trackProductClick };
}
