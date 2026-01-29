"use client";

export default function useCallBehavior() {
  async function trackCall(productId: number | null, productName: string | null) {
    try {
      const { sendBehavior } = await import("@/utils/behavior");
      await sendBehavior({
        page: typeof window !== "undefined" ? window.location.pathname : "",
        behavior: "call",
        productId,
        productName,
        detail: "点击电话咨询",
      });
    } catch (err) {
      console.error("❌ 电话行为记录失败：", err);
    }
  }

  return { trackCall };
}
