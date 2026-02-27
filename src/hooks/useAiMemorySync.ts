"use client";
import { useEffect } from "react";

export function useAiMemorySync() {
  useEffect(() => {
    // ✅ 监听控制台输出（模拟聊天内容监听）
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const nodes = Array.from(m.addedNodes);
        for (const node of nodes) {
          if (node.nodeType === Node.TEXT_NODE) {
            const text = normalizeText(node.textContent);
            if (text && text.length > 5 && !text.startsWith("http")) {
              saveMemory(text);
            }
          }
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    console.log("🧠 Chat memory watcher started");
    return () => observer.disconnect();
  }, []);
}

async function saveMemory(content: string) {
  try {
    await fetch("/api/memory/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project: "gangxintong",
        module: "实时对话",
        source_type: "chat",
        memory_type: "短期",
        content,
      }),
    });
  } catch (err) {
    console.error("❌ Memory save error:", err);
  }
}

function normalizeText(value: string | null): string {
  return typeof value === "string" ? value.trim() : "";
}
