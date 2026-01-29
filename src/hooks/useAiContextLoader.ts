"use client";
import { useEffect, useState } from "react";

export function useAiContextLoader() {
  const [context, setContext] = useState<string>("");

  useEffect(() => {
    async function loadContext() {
      try {
        const res = await fetch("/api/memory/context?limit=10");
        const json = await res.json();
        if (json.success) {
          const summary = json.data
            .map((m: any) => `【${m.module || "未分类"}】${m.content}`)
            .join("\n\n");
          setContext(summary);
          console.log("🧠 已载入历史上下文：", summary);
        }
      } catch (err) {
        console.error("❌ Context load failed:", err);
      }
    }

    loadContext();
  }, []);

  return context;
}
