"use client";

export default function useWechatBehavior() {
  async function trackWechatOpen(productId: number, name: string, spec: string) {
    try {
      const { sendBehavior } = await import("@/utils/behavior");
      await sendBehavior({
        behavior: "wechat",
        page: typeof window !== "undefined" ? window.location.pathname : "",
        productId,
        productName: name,
        specification: spec,
        detail: "用户点击微信二维码",
      });
    } catch (err) {
      console.error("❌ 微信行为记录失败:", err);
    }
  }

  return { trackWechatOpen };
}
