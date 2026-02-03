"use client";
import { useEffect, useState } from "react";

export function useAiContextLoader() {
  const [context, setContext] = useState<string>("");

  useEffect(() => {
    async function loadContext() {
      try {
        const res = await fetch("/api/memory/context?limit=10");
        const json: unknown = await res.json();
        if (isObjectRecord(json) && json.success) {
          const raw = Array.isArray(json.data) ? json.data : [];
          const summary = raw
            .map((m) => formatModuleContent(m))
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

type ModuleContent = {
  module?: unknown;
  content?: unknown;
};

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function formatModuleContent(value: unknown): string {
  const entry = isObjectRecord(value) ? (value as ModuleContent) : {};
  const moduleName =
    typeof entry.module === "string" && entry.module.trim().length > 0
      ? entry.module
      : "未分类";
  const content = typeof entry.content === "string" ? entry.content : "";
  return `【${moduleName}】${content}`;
}
