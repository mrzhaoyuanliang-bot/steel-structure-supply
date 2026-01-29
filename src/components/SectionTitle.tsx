import React from "react";

export default function SectionTitle({
  title,
  className = "",
}: {
  title: string;
  className?: string;
}) {
  return (
    <h2
      className={`text-2xl md:text-[26px] font-bold text-center flex items-center justify-center mb-6 mt-10 ${className}`}
    >
      <span className="w-1.5 h-5 bg-yellow-400 mr-3 rounded"></span>
      {title}
    </h2>
  );
}
