// src/lib/cache-utils.ts
// 缓存管理工具
export interface CacheVersion {
  version: string;
  timestamp: number;
}

const CACHE_VERSION_KEY = "app_cache_version";
const CURRENT_VERSION = "1.0.0"; // 每次重要更新时递增

export const cacheManager = {
  // 获取当前缓存版本
  getCurrentVersion(): CacheVersion | null {
    if (typeof window === "undefined") return null;

    try {
      const stored = localStorage.getItem(CACHE_VERSION_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  },

  // 设置缓存版本
  setVersion(): void {
    if (typeof window === "undefined") return;

    try {
      const version: CacheVersion = {
        version: CURRENT_VERSION,
        timestamp: Date.now(),
      };
      localStorage.setItem(CACHE_VERSION_KEY, JSON.stringify(version));
    } catch (e) {
      console.warn("Failed to set cache version:", e);
    }
  },

  // 检查是否需要更新缓存
  needsUpdate(): boolean {
    const current = this.getCurrentVersion();
    if (!current) return true;

    return current.version !== CURRENT_VERSION;
  },

  // 强制刷新页面
  forceRefresh(): void {
    if (typeof window === "undefined") return;

    // 清除可能的服务工作者缓存
    if ("caches" in window) {
      caches.keys().then((cacheNames) => {
        cacheNames.forEach((cacheName) => {
          if (cacheName.includes("workbox-") || cacheName.includes("next-")) {
            caches.delete(cacheName);
          }
        });
      });
    }

    // 设置新版本标记
    this.setVersion();

    // 强制刷新页面
    window.location.reload();
  },

  // 提示用户更新（用户友好的方式）
  promptUpdate(): void {
    if (typeof window === "undefined") return;

    if (this.needsUpdate()) {
      const message = "发现新版本，点击确定以更新到最新版本";
      if (confirm(message)) {
        this.forceRefresh();
      }
    }
  },

  // 检查并自动更新（静默方式）
  async checkAndAutoUpdate(): Promise<void> {
    if (typeof window === "undefined") return;

    if (this.needsUpdate()) {
      try {
        console.log("🔄 检测到缓存更新，开始清理...");

        // 先设置版本标记，避免重复提示
        this.setVersion();

        // 清理旧缓存
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames.map((name) => {
            if (name.includes("workbox-") || name.includes("next-") || name.includes("http-")) {
              console.log("🗑️ 删除缓存:", name);
              return caches.delete(name);
            }
            return Promise.resolve();
          })
        );

        console.log("✅ 缓存清理完成，准备刷新页面");

        // 延迟刷新，让缓存清理完成
        setTimeout(() => {
          window.location.reload();
        }, 100);
      } catch (error) {
        console.warn("Auto update failed:", error);
      }
    }
  },
};
