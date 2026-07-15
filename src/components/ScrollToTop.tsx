"use client";

import { useEffect, useState } from "react";
import { ChevronUp } from "lucide-react";
import { usePathname } from "next/navigation";

export default function ScrollToTop() {
  const [visible, setVisible] = useState(false);
  const [occluded, setOccluded] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const syncVisible = () => {
      const threshold = Math.max(300, window.innerHeight * 0.6);
      setVisible(window.scrollY > threshold);
    };

    syncVisible();
    const rafId = window.requestAnimationFrame(syncVisible);
    const timerId = window.setTimeout(syncVisible, 300);
    window.addEventListener("scroll", syncVisible, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener("scroll", syncVisible);
    };
  }, [pathname]);

  useEffect(() => {
    const targets = Array.from(document.querySelectorAll("[data-scroll-top-avoid], footer"));
    if (targets.length === 0) return;

    const intersectingTargets = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            intersectingTargets.add(entry.target);
          } else {
            intersectingTargets.delete(entry.target);
          }
        });
        setOccluded(intersectingTargets.size > 0);
      },
      { rootMargin: "0px 0px -56px 0px" }
    );

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={`
    fixed
    bottom-[max(1rem,env(safe-area-inset-bottom))]
    right-3
    sm:bottom-10
    sm:right-6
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
    ${visible && !occluded ? "visible opacity-100" : "invisible pointer-events-none opacity-0"}
  `}
      aria-label="Back to top"
      aria-hidden={!visible || occluded}
      tabIndex={visible && !occluded ? 0 : -1}
      title="Back to top"
    >
      <ChevronUp size={22} />
    </button>
  );
}
