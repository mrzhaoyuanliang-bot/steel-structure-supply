/* =======================================================
   📡 钢信通 Service Worker v1.3
   功能：离线缓存 + 推送提醒 + 通知点击跳转
   ======================================================= */

// ✅ 安装阶段：预缓存关键文件
self.addEventListener("install", (event) => {
  console.log("⚙️ [Service Worker] 已安装。");
  event.waitUntil(
    caches.open("sxt-cache-v2").then((cache) => {
      return cache.addAll([
        "/",
        "/index.html",
        "/manifest.json",
        "/icons/icon-192.png",
        "/icons/icon-512.png",
      ]);
    })
  );
  self.skipWaiting(); // 立即激活新版本
});

// ✅ 激活阶段：清理旧缓存
self.addEventListener("activate", (event) => {
  console.log("🚀 [Service Worker] 已激活。");
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.filter((name) => name !== "sxt-cache-v2").map((name) => caches.delete(name))
      );
    })
  );
  return self.clients.claim();
});

// ✅ 拦截网络请求并缓存资源（离线访问）
self.addEventListener("fetch", (event) => {
  // 不缓存 Next 产物与上传资源，避免更新后仍命中旧缓存
  try {
    const url = new URL(event.request.url);
    if (event.request.method !== "GET") return;
    if (url.pathname.startsWith("/_next/") || url.pathname.startsWith("/uploads/")) {
      event.respondWith(fetch(event.request));
      return;
    }
  } catch {
    // ignore
  }

  event.respondWith(
    caches.match(event.request).then((response) => {
      // 如果缓存中有，就用缓存；否则请求网络并缓存
      return (
        response ||
        fetch(event.request)
          .then((res) => {
            const resClone = res.clone();
            caches.open("sxt-cache-v2").then((cache) => {
              cache.put(event.request, resClone);
            });
            return res;
          })
          .catch(
            () => caches.match("/index.html") // 离线时回退到主页
          )
      );
    })
  );
});

/* =======================================================
   🔔 推送通知逻辑（来自 FastAPI / WebPush）
   ======================================================= */

// ✅ 接收后台推送事件
self.addEventListener("push", (event) => {
  if (!event.data) return;

  const data = event.data.json();
  console.log("📩 [Service Worker] 收到推送:", data);

  const title = "钢信通价格提醒";
  const options = {
    body: `${data.product_name} 最新报价：${data.new_price} 元/吨`,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    vibrate: [200, 100, 200],
    data: {
      url: "/favorites", // 点击通知后跳转收藏页
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// ✅ 用户点击通知时执行
self.addEventListener("notificationclick", (event) => {
  console.log("🖱️ 用户点击了通知");
  event.notification.close();
  const targetUrl = event.notification.data.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window" }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(targetUrl) && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// ✅ 当推送被关闭时打印日志（调试用）
self.addEventListener("notificationclose", (event) => {
  console.log("🔕 通知被用户关闭:", event.notification);
});
