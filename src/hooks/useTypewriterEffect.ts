"use client";

import { useEffect, useRef, useState } from "react";

export default function useTypewriterEffect(text: string, speed = 40) {
  const [display, setDisplay] = useState("");
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!text) {
      setDisplay("");
      return;
    }

    // 先清空（避免切换内容时残留）
    setDisplay("");

    let index = 0;

    // 清除旧的计时器
    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      index++;
      setDisplay(text.slice(0, index));

      if (index >= text.length) {
        if (timerRef.current) clearInterval(timerRef.current);
      }
    }, speed);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [text, speed]);

  return display;
}
