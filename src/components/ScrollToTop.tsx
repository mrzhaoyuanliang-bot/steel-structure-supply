"use client";

import { useEffect, useState } from "react";
import { ChevronUp } from "lucide-react";
import { usePathname } from "next/navigation";

export default function ScrollToTop() {
  const [visible, setVisible] = useState(false);
  const pathname = usePathname();

  const isProductDetail = pathname?.startsWith("/products/") ?? false;

  useEffect(() => {
    const handleScroll = () => {
      setVisible(window.scrollY > 150);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (isProductDetail) return null;

  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={`
    fixed
    bottom-[40px]    /* 和原来位置一样 */
    right-6
    w-11 h-11
    flex items-center justify-center
    rounded-full
    bg-white
    text-gray-800
    border border-gray-200
    shadow-lg shadow-black/10
    hover:bg-gray-100
    hover:shadow-xl
    transition-all duration-300
    z-[90]
    ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}
  `}
      aria-label="返回顶部"
      title="返回顶部"
    >
      <ChevronUp size={22} />
    </button>
  );
}
