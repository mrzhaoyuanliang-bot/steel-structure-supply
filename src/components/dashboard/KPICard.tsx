// src/components/dashboard/KPICard.tsx
"use client";

import React from "react";

type KPICardProps = {
  title: string;
  value: string | number;
  subtitle?: string;
};

export const KPICard: React.FC<KPICardProps> = ({ title, value, subtitle }) => {
  const display = typeof value === "number" ? value.toLocaleString() : String(value ?? "");
  return (
    <div className="bg-white rounded-lg shadow p-4 h-full flex flex-col justify-between">
      <div>
        <div className="text-sm text-gray-500 mb-1">{title}</div>
        <div className="text-2xl font-semibold">{display}</div>
      </div>
      {subtitle ? <div className="text-xs text-gray-400 mt-2">{subtitle}</div> : null}
    </div>
  );
};

export default KPICard;
