// src/lib/memoryWatcher.ts
export async function recordMemory(content: string, aiSummary = "", module = "聊天记录") {
  try {
    const res = await fetch("/api/memory/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project: "gangxintong",
        module,
        memory_type: "短期",
        source_type: "chat",
        content,
        aiSummary,
      }),
    });

    const data = await res.json();
    console.log("🧠 记忆写入结果：", data);
    return data;
  } catch (err) {
    console.error("❌ 记忆写入失败：", err);
  }
}
