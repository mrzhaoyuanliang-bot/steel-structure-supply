let ws: WebSocket | null = null;

/**
 * 建立 WebSocket 连接并监听消息
 * @param onMessage - 当收到后端推送时执行的回调函数
 */
export const connectWebSocket = (onMessage: (data: unknown) => void) => {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    // ⚙️ 修改端口号为你 FastAPI 实际运行端口（一般是 8081）
    ws = new WebSocket("ws://127.0.0.1:8081/ws/prices");

    ws.onopen = () => console.log("✅ WebSocket 已连接");
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        onMessage(msg);
      } catch (err) {
        console.error("❌ 解析推送数据失败:", err);
      }
    };
    ws.onclose = () => console.log("⚠️ WebSocket 已断开（可能未启动后台）");
    ws.onerror = () => {
      console.warn("⚠️ WebSocket 暂未连接到服务器（忽略此提示）");
    };
  }
  return ws;
};
