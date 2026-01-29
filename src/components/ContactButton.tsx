"use client";

import { useState, useEffect } from "react";
import { ArrowUp } from "lucide-react";

export default function ContactButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setVisible(window.scrollY > 300);
    }

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="
        fixed bottom-6 right-24   /* ⚠️ 给 AI 悬浮按钮让位 */
        bg-gray-800 text-white 
        p-3 rounded-full shadow-xl 
        hover:bg-black transition 
        z-[90]
      "
    >
      <ArrowUp size={20} />
    </button>
  );
}
