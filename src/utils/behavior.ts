// utils/behavior.ts
const USER_ID_KEY = "gxt_user_id";

export function getBehaviorUserId() {
  try {
    if (typeof window === "undefined") return "guest";
    let id = localStorage.getItem(USER_ID_KEY);
    if (!id) {
      id = `guest-${Math.random().toString(36).slice(2)}${Date.now()}`;
      localStorage.setItem(USER_ID_KEY, id);
    }
    return id;
  } catch {
    return "guest";
  }
}

export async function sendBehavior(
  data: Record<string, unknown>,
  opts?: {
    keepalive?: boolean;
    useBeacon?: boolean;
  }
) {
  const payload = {
    ...data,
    userId: data?.userId || getBehaviorUserId(),
    timestamp: Date.now(),
  };

  try {
    if (opts?.useBeacon && typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      navigator.sendBeacon("/api/behavior", blob);
      return;
    }
  } catch {}

  try {
    await fetch("/api/behavior", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: opts?.keepalive ?? true,
      cache: "no-store",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    if (offline || msg.includes("Failed to fetch")) return;
    if (process.env.NODE_ENV === "development") {
      console.warn("⚠️ 行为上报失败：", err);
    }
  }
}
