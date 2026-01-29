"use client";

import { useEffect, useState } from "react";

export default function AiBubble({ text, role }: { text: string; role: "user" | "assistant" }) {
  const [display, setDisplay] = useState(
    role === "user" ? text : "" // 用户消息不需要打字机
  );

  useEffect(() => {
    if (role === "user") return;

    let index = 0;
    const timer = setInterval(() => {
      setDisplay(text.slice(0, index));
      index++;
      if (index > text.length) clearInterval(timer);
    }, 20);

    return () => clearInterval(timer);
  }, [text, role]);

  return (
    <div
      className={`px-3 py-2 rounded-xl text-sm max-w-[85%] leading-relaxed ${
        role === "user" ? "ml-auto bg-black text-white" : "mr-auto bg-blue-100 text-gray-900"
      }`}
    >
      {display}
    </div>
  );
}
