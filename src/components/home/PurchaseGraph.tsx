"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { motion, type PanInfo, useReducedMotion } from "framer-motion";
import {
  Activity,
  Calculator,
  ClipboardList,
  Copy,
  Download,
  Factory,
  FileText,
  FolderOpen,
  Heart,
  Home,
  Newspaper,
  PackageSearch,
  Ruler,
  Scale,
  Search,
  Smartphone,
  ScrollText,
} from "lucide-react";

type GraphVariant = "desktop" | "mobile" | "favorites";

type BusinessNode = {
  id: string;
  label: string;
  href: string;
  requiresAuth?: boolean;
  orbit?: OrbitConfig;
  x: number;
  y: number;
  size: "center" | "large" | "small";
  tone: "gold" | "blue" | "green" | "slate";
  icon: typeof Search;
  float: number;
};

type OrbitConfig = {
  radiusX: number;
  radiusY: number;
  phase: number;
  duration: number;
};

type OrbitPoint = {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  zIndex: number;
};

type MicroNode = {
  x: string;
  y: string;
  r: number;
  pulseR: number;
  tone: "white" | "blue" | "gold" | "red";
  delay: number;
};

type GraphEdge = {
  from: string;
  to: string;
  kind?: "primary" | "direct";
};

type NodeOffset = {
  x: number;
  y: number;
};

type GraphSize = {
  width: number;
  height: number;
};

function productCategoryHref(category: string) {
  return `/products?category=${encodeURIComponent(category)}`;
}

function productTypeHref(type: string, category: string) {
  const params = new URLSearchParams();
  params.set("category", category);
  params.set("type", type);
  return `/products?${params.toString()}`;
}

const DESKTOP_NODES: BusinessNode[] = [
  {
    id: "home",
    label: "钢信通",
    href: "/",
    x: 52,
    y: 50,
    size: "center",
    tone: "gold",
    icon: Home,
    float: 1.2,
  },
  {
    id: "prices",
    label: "价格查询",
    href: "/prices",
    x: 30,
    y: 34,
    size: "large",
    tone: "gold",
    icon: Search,
    float: 1.8,
  },
  {
    id: "products",
    label: "产品中心",
    href: "/products",
    x: 70,
    y: 32,
    size: "large",
    tone: "blue",
    icon: PackageSearch,
    float: 1.5,
  },
  {
    id: "weights",
    label: "理论重量",
    href: "/weights",
    x: 72,
    y: 64,
    size: "large",
    tone: "green",
    icon: Scale,
    float: 1.6,
  },
  {
    id: "standards",
    label: "国家标准",
    href: "/standards",
    x: 30,
    y: 66,
    size: "large",
    tone: "slate",
    icon: ScrollText,
    float: 1.4,
  },
  {
    id: "market",
    label: "行情中心",
    href: "/market",
    x: 52,
    y: 22,
    size: "small",
    tone: "blue",
    icon: Activity,
    float: 1.7,
  },
  {
    id: "reports",
    label: "每日价格",
    href: "/price-reports",
    x: 87,
    y: 48,
    size: "small",
    tone: "gold",
    icon: Newspaper,
    float: 1.5,
  },
  {
    id: "projects",
    label: "加工项目",
    href: "/projects",
    x: 54,
    y: 80,
    size: "small",
    tone: "green",
    icon: Factory,
    float: 1.6,
  },
  {
    id: "budget",
    label: "预算测算",
    href: "/budget",
    x: 14,
    y: 49,
    size: "small",
    tone: "slate",
    icon: Calculator,
    float: 1.3,
  },
];

const MOBILE_NODES: BusinessNode[] = [
  {
    id: "products",
    label: "产品中心",
    href: "/products",
    x: 50,
    y: 45,
    size: "center",
    tone: "blue",
    icon: PackageSearch,
    float: 1,
  },
  {
    id: "strip",
    label: "带钢",
    href: productCategoryHref("带钢"),
    x: 31,
    y: 25,
    size: "large",
    tone: "gold",
    icon: PackageSearch,
    float: 1.4,
  },
  {
    id: "pipe",
    label: "管材",
    href: productCategoryHref("管材"),
    x: 69,
    y: 25,
    size: "large",
    tone: "blue",
    icon: PackageSearch,
    float: 1.2,
  },
  {
    id: "profile",
    label: "型钢",
    href: productCategoryHref("型钢"),
    x: 50,
    y: 72,
    size: "large",
    tone: "green",
    icon: Factory,
    float: 1.3,
  },
  {
    id: "strip-hot",
    label: "热轧",
    href: productTypeHref("strip_hot", "带钢"),
    x: 14,
    y: 39,
    size: "small",
    tone: "gold",
    icon: Ruler,
    float: 1.2,
  },
  {
    id: "strip-gi",
    label: "镀锌带",
    href: productTypeHref("strip_galvanized", "带钢"),
    x: 23,
    y: 58,
    size: "small",
    tone: "slate",
    icon: Ruler,
    float: 1.2,
  },
  {
    id: "square-pipe",
    label: "方矩管",
    href: productTypeHref("square_rect_pipe", "管材"),
    x: 86,
    y: 39,
    size: "small",
    tone: "blue",
    icon: Ruler,
    float: 1.4,
  },
  {
    id: "gi-pipe",
    label: "镀锌管",
    href: productTypeHref("pipe_gi", "管材"),
    x: 77,
    y: 58,
    size: "small",
    tone: "blue",
    icon: Ruler,
    float: 1.3,
  },
  {
    id: "c-steel",
    label: "C型钢",
    href: productTypeHref("c_steel", "型钢"),
    x: 31,
    y: 86,
    size: "small",
    tone: "green",
    icon: Ruler,
    float: 1.2,
  },
  {
    id: "h-steel",
    label: "H型钢",
    href: productTypeHref("h_steel", "型钢"),
    x: 69,
    y: 86,
    size: "small",
    tone: "green",
    icon: Ruler,
    float: 1.2,
  },
];

const FAVORITES_NODES: BusinessNode[] = [
  {
    id: "favorites",
    label: "收藏夹",
    href: "/favorites",
    requiresAuth: true,
    x: 50,
    y: 50,
    size: "center",
    tone: "gold",
    icon: Heart,
    float: 1,
  },
  {
    id: "copy-quote",
    label: "复制报价",
    href: "/favorites",
    requiresAuth: true,
    orbit: { radiusX: 34, radiusY: 21, phase: 180, duration: 34 },
    x: 50,
    y: 50,
    size: "large",
    tone: "blue",
    icon: Copy,
    float: 1.35,
  },
  {
    id: "download-quote",
    label: "下载报价单",
    href: "/favorites",
    requiresAuth: true,
    orbit: { radiusX: 34, radiusY: 21, phase: 270, duration: 34 },
    x: 50,
    y: 50,
    size: "large",
    tone: "green",
    icon: Download,
    float: 1.25,
  },
  {
    id: "quote-list",
    label: "报价清单",
    href: "/favorites",
    requiresAuth: true,
    orbit: { radiusX: 34, radiusY: 21, phase: 90, duration: 34 },
    x: 50,
    y: 50,
    size: "large",
    tone: "slate",
    icon: ClipboardList,
    float: 1.3,
  },
  {
    id: "pwa-quote",
    label: "PWA3秒报价",
    href: "/",
    orbit: { radiusX: 34, radiusY: 21, phase: 0, duration: 34 },
    x: 50,
    y: 50,
    size: "large",
    tone: "blue",
    icon: Smartphone,
    float: 1.4,
  },
];

const DESKTOP_EDGES: GraphEdge[] = [
  { from: "home", to: "prices" },
  { from: "home", to: "products" },
  { from: "home", to: "weights" },
  { from: "home", to: "standards" },
  { from: "home", to: "market" },
  { from: "home", to: "reports" },
  { from: "home", to: "projects" },
  { from: "home", to: "budget" },
];

const MOBILE_EDGES: GraphEdge[] = [
  { from: "products", to: "strip", kind: "primary" },
  { from: "products", to: "pipe", kind: "primary" },
  { from: "products", to: "profile", kind: "primary" },
  { from: "strip", to: "strip-hot", kind: "primary" },
  { from: "strip", to: "strip-gi", kind: "primary" },
  { from: "pipe", to: "square-pipe", kind: "primary" },
  { from: "pipe", to: "gi-pipe", kind: "primary" },
  { from: "profile", to: "c-steel", kind: "primary" },
  { from: "profile", to: "h-steel", kind: "primary" },
  { from: "products", to: "strip-hot", kind: "direct" },
  { from: "products", to: "strip-gi", kind: "direct" },
  { from: "products", to: "square-pipe", kind: "direct" },
  { from: "products", to: "gi-pipe", kind: "direct" },
  { from: "products", to: "c-steel", kind: "direct" },
  { from: "products", to: "h-steel", kind: "direct" },
];

const TONE_CLASSES = {
  gold: {
    node: "border-yellow-300/45 bg-yellow-300/15 text-yellow-50 shadow-yellow-400/20",
    icon: "bg-yellow-300/20 text-yellow-200",
    dot: "fill-yellow-300",
  },
  blue: {
    node: "border-sky-300/35 bg-sky-300/12 text-sky-50 shadow-sky-400/15",
    icon: "bg-sky-300/15 text-sky-200",
    dot: "fill-sky-300",
  },
  green: {
    node: "border-emerald-300/35 bg-emerald-300/12 text-emerald-50 shadow-emerald-400/15",
    icon: "bg-emerald-300/15 text-emerald-200",
    dot: "fill-emerald-300",
  },
  slate: {
    node: "border-white/25 bg-white/10 text-white shadow-white/10",
    icon: "bg-white/12 text-white",
    dot: "fill-white",
  },
};

const FAVORITE_FILE_TONE_CLASSES = {
  gold: {
    node: "border-yellow-300/65 bg-yellow-400/20 text-yellow-50 shadow-yellow-400/30",
    file: "border-yellow-100/78 bg-yellow-100/34 text-yellow-50 shadow-yellow-300/35",
    accent: "bg-yellow-200/25 text-yellow-100",
    line: "bg-yellow-50/78",
  },
  blue: {
    node: "border-sky-300/60 bg-sky-500/22 text-sky-50 shadow-sky-400/25",
    file: "border-sky-100/74 bg-sky-100/30 text-sky-50 shadow-sky-300/32",
    accent: "bg-sky-200/22 text-sky-50",
    line: "bg-sky-50/76",
  },
  green: {
    node: "border-emerald-300/60 bg-emerald-500/22 text-emerald-50 shadow-emerald-400/25",
    file: "border-emerald-100/74 bg-emerald-100/30 text-emerald-50 shadow-emerald-300/32",
    accent: "bg-emerald-200/22 text-emerald-50",
    line: "bg-emerald-50/76",
  },
  slate: {
    node: "border-slate-100/48 bg-slate-200/18 text-white shadow-white/18",
    file: "border-white/70 bg-white/28 text-white shadow-white/24",
    accent: "bg-white/18 text-white",
    line: "bg-white/76",
  },
};

const INDUSTRIAL_TONE_CLASSES = {
  gold: {
    plate:
      "border-yellow-200/58 bg-[linear-gradient(135deg,rgba(255,255,255,0.16),rgba(68,64,60,0.58)_38%,rgba(24,24,27,0.74))] text-yellow-50 shadow-yellow-500/18",
    icon: "border-yellow-100/35 bg-yellow-200/16 text-yellow-100",
    bolt: "bg-yellow-200/70",
  },
  blue: {
    plate:
      "border-sky-100/42 bg-[linear-gradient(135deg,rgba(255,255,255,0.14),rgba(51,65,85,0.54)_38%,rgba(15,23,42,0.74))] text-sky-50 shadow-sky-400/14",
    icon: "border-sky-100/28 bg-sky-200/14 text-sky-100",
    bolt: "bg-sky-200/62",
  },
  green: {
    plate:
      "border-emerald-100/42 bg-[linear-gradient(135deg,rgba(255,255,255,0.14),rgba(20,83,45,0.46)_38%,rgba(15,23,42,0.76))] text-emerald-50 shadow-emerald-400/14",
    icon: "border-emerald-100/28 bg-emerald-200/14 text-emerald-100",
    bolt: "bg-emerald-200/62",
  },
  slate: {
    plate:
      "border-white/34 bg-[linear-gradient(135deg,rgba(255,255,255,0.16),rgba(71,85,105,0.48)_38%,rgba(15,23,42,0.78))] text-white shadow-white/12",
    icon: "border-white/24 bg-white/12 text-white",
    bolt: "bg-white/55",
  },
};

function stableNumber(value: number, digits = 3) {
  return Number(value.toFixed(digits)).toString();
}

function createMicroNodes(count: number): MicroNode[] {
  return Array.from({ length: count }, (_, i) => {
    const cluster = i % 4;
    const center =
      cluster === 0
        ? { x: 36, y: 38 }
        : cluster === 1
          ? { x: 63, y: 36 }
          : cluster === 2
            ? { x: 58, y: 66 }
            : { x: 28, y: 64 };
    const angle = i * 2.399963;
    const spread = 6 + ((i * 17) % 23);
    const x = Math.max(5, Math.min(95, center.x + Math.cos(angle) * spread + ((i * 7) % 9) - 4));
    const y = Math.max(6, Math.min(94, center.y + Math.sin(angle) * spread + ((i * 11) % 7) - 3));
    const tone = i % 19 === 0 ? "red" : i % 11 === 0 ? "gold" : i % 5 === 0 ? "blue" : "white";
    const r = i % 13 === 0 ? 0.8 : i % 7 === 0 ? 0.55 : 0.34;
    return {
      x: stableNumber(x),
      y: stableNumber(y),
      r,
      pulseR: Number(stableNumber(r * 1.32)),
      tone,
      delay: (i % 9) * 0.25,
    };
  });
}

const DESKTOP_MICRO_NODES = createMicroNodes(150);
const MOBILE_MICRO_NODES = createMicroNodes(92);

const FAVORITES_SATELLITES = Array.from({ length: 18 }, (_, index) => {
  const angle = index * 20;
  const ring = index % 3;
  const tone =
    index % 5 === 0 ? "gold" : index % 4 === 0 ? "green" : index % 2 === 0 ? "blue" : "slate";
  return {
    id: `favorite-satellite-${index}`,
    angle,
    radiusX: ring === 0 ? 35 : ring === 1 ? 30 : 22,
    radiusY: ring === 0 ? 23 : ring === 1 ? 19 : 15,
    size: ring === 0 ? 8 : ring === 1 ? 6 : 4,
    duration: 34 + ring * 7,
    delay: index * -0.8,
    tone,
  };
});

function buildOrbitPoints(orbit: OrbitConfig, graphSize: GraphSize): OrbitPoint[] {
  return Array.from({ length: 9 }, (_, index) => {
    const rad = ((orbit.phase + index * 45) * Math.PI) / 180;
    const depth = (Math.sin(rad) + 1) / 2;

    return {
      x: Math.cos(rad) * graphSize.width * (orbit.radiusX / 100),
      y: Math.sin(rad) * graphSize.height * (orbit.radiusY / 100),
      scale: 0.78 + depth * 0.34,
      opacity: 0.62 + depth * 0.38,
      zIndex: depth > 0.62 ? 45 : depth < 0.38 ? 15 : 28,
    };
  });
}

function buildOrbitPointAt(
  orbit: OrbitConfig,
  graphSize: GraphSize,
  timeSeconds: number
): OrbitPoint {
  const rad = ((orbit.phase + (timeSeconds * 360) / orbit.duration) * Math.PI) / 180;
  const depth = (Math.sin(rad) + 1) / 2;

  return {
    x: Math.cos(rad) * graphSize.width * (orbit.radiusX / 100),
    y: Math.sin(rad) * graphSize.height * (orbit.radiusY / 100),
    scale: 0.76 + depth * 0.36,
    opacity: 0.76 + depth * 0.22,
    zIndex: depth > 0.62 ? 45 : depth < 0.38 ? 15 : 28,
  };
}

function getNodeMap(nodes: BusinessNode[]) {
  return new Map(nodes.map((node) => [node.id, node]));
}

function microFill(tone: MicroNode["tone"]) {
  if (tone === "blue") return "rgba(56,189,248,0.82)";
  if (tone === "gold") return "rgba(250,204,21,0.9)";
  if (tone === "red") return "rgba(248,113,113,0.82)";
  return "rgba(255,255,255,0.72)";
}

function FavoriteFileGlyph({ node, center = false }: { node: BusinessNode; center?: boolean }) {
  const tone = FAVORITE_FILE_TONE_CLASSES[node.tone];
  const Icon = node.icon;
  const isCopy = node.id === "copy-quote";
  const isPwa = node.id === "pwa-quote";
  const isList = node.id === "quote-list";

  if (center) {
    return (
      <span className="relative flex h-10 w-11 items-center justify-center">
        <span
          className={`absolute left-1 top-2 h-7 w-9 rounded-[7px] border ${tone.file} shadow-lg backdrop-blur-md`}
        />
        <span
          className={`absolute left-2 top-0.5 h-3 w-5 rounded-t-[5px] border border-b-0 ${tone.file}`}
        />
        <FolderOpen
          className="relative z-10 text-yellow-100 drop-shadow"
          size={26}
          strokeWidth={2}
        />
      </span>
    );
  }

  return (
    <span className="relative flex h-8 w-8 items-center justify-center">
      {isCopy && (
        <>
          <span
            className={`absolute left-1 top-1 h-6 w-5 -rotate-6 rounded-[5px] border ${tone.file}`}
          />
          <span
            className={`absolute left-2 top-0.5 h-6 w-5 rotate-3 rounded-[5px] border ${tone.file}`}
          />
        </>
      )}
      <span
        className={`relative flex h-7 w-6 items-center justify-center overflow-hidden rounded-[5px] border ${tone.file} shadow-lg backdrop-blur-md`}
      >
        <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-bl-[4px] border-b border-l border-white/25 bg-white/24" />
        {isPwa ? (
          <>
            <Smartphone
              className="relative z-10 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]"
              size={16}
              strokeWidth={2.6}
            />
            <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border border-white/65 bg-white/34 text-white">
              <FileText size={9} strokeWidth={2.6} />
            </span>
          </>
        ) : (
          <Icon
            className="relative z-10 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]"
            size={15}
            strokeWidth={2.65}
          />
        )}
        <span className="absolute bottom-1.5 left-1 right-1 flex flex-col gap-[2px]">
          <span className={`h-[1.5px] rounded-full ${tone.line}`} />
          <span className={`h-[1.5px] w-3/4 rounded-full ${tone.line}`} />
        </span>
        {isList && (
          <span className="absolute left-1 top-[7px] flex flex-col gap-[3px]">
            <span className="h-[3px] w-[3px] rounded-full bg-white/85" />
            <span className="h-[3px] w-[3px] rounded-full bg-white/78" />
          </span>
        )}
      </span>
    </span>
  );
}

function GraphNode({
  node,
  compact,
  graphSize,
  favoriteFileMode,
  onHoverChange,
  onHoverNodeChange,
  onDragMove,
  onDragDone,
}: {
  node: BusinessNode;
  compact: boolean;
  graphSize: GraphSize;
  favoriteFileMode?: boolean;
  onHoverChange?: (hovered: boolean) => void;
  onHoverNodeChange?: (id: string | null) => void;
  onDragMove: (id: string, offset: NodeOffset) => void;
  onDragDone: (id: string) => void;
}) {
  const movedRef = useRef(false);
  const reduceMotion = useReducedMotion();
  const Icon = node.icon;
  const isCenter = node.size === "center";
  const isSmall = node.size === "small";
  const industrialMode = !compact && !favoriteFileMode;
  const sizeClass = isCenter
    ? industrialMode
      ? "w-[96px] h-[74px]"
      : "w-[84px] h-[84px]"
    : isSmall
      ? industrialMode
        ? "w-[82px] h-[48px]"
        : "w-[48px] h-[48px]"
      : industrialMode
        ? "w-[88px] h-[54px]"
        : "w-[62px] h-[62px]";
  const labelClass = isCenter
    ? industrialMode
      ? "text-[12px]"
      : "text-[12px]"
    : isSmall
      ? industrialMode
        ? "text-[10px]"
        : "text-[10px]"
      : industrialMode
        ? "text-[10px]"
        : "text-[10px]";
  const iconSize = isCenter ? 18 : 14;
  const baseTone = TONE_CLASSES[node.tone];
  const industrialTone = INDUSTRIAL_TONE_CLASSES[node.tone];
  const favoriteTone = FAVORITE_FILE_TONE_CLASSES[node.tone];
  const nodeTone = favoriteFileMode ? favoriteTone.node : baseTone.node;
  const orbit = node.orbit;
  const orbitPoints = orbit ? buildOrbitPoints(orbit, graphSize) : null;
  const depthClass = compact ? (isCenter ? "z-30" : isSmall ? "z-20" : "z-[25]") : "z-20";

  return (
    <motion.div
      drag={!orbit}
      dragElastic={0.18}
      dragMomentum={false}
      dragSnapToOrigin
      onPointerEnter={() => {
        onHoverChange?.(true);
        onHoverNodeChange?.(node.id);
      }}
      onPointerLeave={() => {
        onHoverChange?.(false);
        onHoverNodeChange?.(null);
      }}
      onDragStart={() => {
        onHoverChange?.(true);
        onHoverNodeChange?.(node.id);
        movedRef.current = true;
      }}
      onDrag={(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        onDragMove(node.id, info.offset);
      }}
      onDragEnd={() => {
        onDragDone(node.id);
        onHoverChange?.(false);
        onHoverNodeChange?.(null);
        window.setTimeout(() => {
          movedRef.current = false;
        }, 220);
      }}
      animate={
        reduceMotion
          ? undefined
          : orbitPoints
            ? {
                x: orbitPoints.map((point) => point.x),
                y: orbitPoints.map((point) => point.y),
                scale: orbitPoints.map((point) => point.scale),
                opacity: orbitPoints.map((point) => point.opacity),
                zIndex: orbitPoints.map((point) => point.zIndex),
              }
            : {
                x: [0, node.float, 0, -node.float, 0],
                y: [0, -node.float, 0, node.float, 0],
                scale: isCenter ? [1, 1.035, 1] : [1, 1.018, 1],
              }
      }
      transition={
        reduceMotion
          ? undefined
          : orbit
            ? {
                duration: orbit.duration,
                repeat: Infinity,
                ease: "linear",
              }
            : {
                duration: isCenter ? 4.8 : 5.8 + node.float,
                repeat: Infinity,
                ease: "easeInOut",
              }
      }
      whileHover={{ scale: isCenter ? 1.06 : 1.05 }}
      whileTap={{ scale: 0.96 }}
      whileDrag={{
        scale: isCenter ? 1.08 : 1.06,
        zIndex: 40,
        transition: { type: "spring", stiffness: 300, damping: 24 },
      }}
      className={`absolute block outline-none ${depthClass}`}
      style={{
        left: `${node.x}%`,
        top: `${node.y}%`,
        touchAction: orbit ? "manipulation" : "none",
        transformStyle: "preserve-3d",
      }}
    >
      <Link
        href={node.href}
        aria-label={node.label}
        draggable={false}
        onClick={async (event) => {
          if (movedRef.current) {
            event.preventDefault();
            movedRef.current = false;
            return;
          }

          if (!node.requiresAuth) return;

          event.preventDefault();
          try {
            const res = await fetch("/api/auth/me", {
              credentials: "include",
              cache: "no-store",
            });
            if (res.status !== 401) {
              const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
              if (data?.loggedIn) {
                window.location.href = node.href;
                return;
              }
            }
          } catch {
            // Fall through to login.
          }

          window.location.href = `/login?next=${encodeURIComponent(node.href)}`;
        }}
        className={
          industrialMode
            ? `${sizeClass} group/node relative flex -translate-x-1/2 -translate-y-1/2 cursor-grab select-none flex-col items-center justify-center gap-1 overflow-hidden rounded-[18px] border ${industrialTone.plate} text-center shadow-2xl backdrop-blur-xl active:cursor-grabbing`
            : `${sizeClass} group/node flex -translate-x-1/2 -translate-y-1/2 cursor-grab select-none flex-col items-center justify-center gap-1 rounded-full border ${nodeTone} text-center shadow-2xl backdrop-blur-xl active:cursor-grabbing`
        }
      >
        {industrialMode ? (
          <>
            <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/42" />
            <span className="pointer-events-none absolute inset-x-2 bottom-1 h-px bg-black/25" />
            <span
              className={`pointer-events-none absolute left-2 top-2 h-1.5 w-1.5 rounded-full ${industrialTone.bolt} shadow-[0_0_5px_rgba(255,255,255,0.22)]`}
            />
            <span
              className={`pointer-events-none absolute right-2 top-2 h-1.5 w-1.5 rounded-full ${industrialTone.bolt} shadow-[0_0_5px_rgba(255,255,255,0.22)]`}
            />
            <span
              className={`inline-flex items-center justify-center rounded-full border ${industrialTone.icon} ${
                isCenter ? "h-8 w-8" : "h-6 w-6"
              }`}
            >
              <Icon size={iconSize} strokeWidth={2.25} />
            </span>
            <span className={`${labelClass} max-w-[5.8em] font-extrabold leading-tight`}>
              {node.label}
            </span>
          </>
        ) : favoriteFileMode ? (
          <FavoriteFileGlyph node={node} center={isCenter} />
        ) : (
          <span
            className={`inline-flex items-center justify-center rounded-full ${baseTone.icon} ${
              isCenter ? "h-8 w-8" : "h-6 w-6"
            }`}
          >
            <Icon size={iconSize} strokeWidth={2.2} />
          </span>
        )}
        {!industrialMode ? (
          <span className={`${labelClass} max-w-[4.8em] font-extrabold leading-tight`}>
            {node.label}
          </span>
        ) : null}
      </Link>
    </motion.div>
  );
}

function handleFavoriteNodeClick(event: ReactMouseEvent<HTMLAnchorElement>, node: BusinessNode) {
  if (!node.requiresAuth) return;

  event.preventDefault();
  fetch("/api/auth/me", {
    credentials: "include",
    cache: "no-store",
  })
    .then(async (res) => {
      if (res.status !== 401) {
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (data?.loggedIn) {
          window.location.href = node.href;
          return;
        }
      }

      window.location.href = `/login?next=${encodeURIComponent(node.href)}`;
    })
    .catch(() => {
      window.location.href = `/login?next=${encodeURIComponent(node.href)}`;
    });
}

function FavoriteOrbitNode({
  node,
  point,
  scale,
  opacity,
  zIndex,
  onHoverChange,
  onDragMove,
  onDragDone,
  orbitTime,
}: {
  node: BusinessNode;
  point: { x: number; y: number };
  scale: number;
  opacity: number;
  zIndex: number;
  onHoverChange: (hovered: boolean) => void;
  onDragMove: (id: string, offset: NodeOffset) => void;
  onDragDone: (id: string) => void;
  orbitTime: number;
}) {
  const movedRef = useRef(false);
  if (!node.orbit) return null;

  const tone = FAVORITE_FILE_TONE_CLASSES[node.tone];
  const orbitPoint = buildOrbitPointAt(node.orbit, { width: 100, height: 100 }, orbitTime);
  const depth = (orbitPoint.scale - 0.76) / 0.36;

  return (
    <motion.div
      drag
      dragElastic={0.18}
      dragMomentum={false}
      dragSnapToOrigin
      onPointerEnter={() => onHoverChange(true)}
      onPointerLeave={() => onHoverChange(false)}
      onDragStart={() => {
        onHoverChange(true);
        movedRef.current = true;
      }}
      onDrag={(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        onDragMove(node.id, info.offset);
      }}
      onDragEnd={() => {
        onDragDone(node.id);
        onHoverChange(false);
        window.setTimeout(() => {
          movedRef.current = false;
        }, 220);
      }}
      className="absolute block outline-none"
      style={{
        left: `${point.x}%`,
        top: `${point.y}%`,
        opacity,
        zIndex,
        touchAction: "none",
      }}
    >
      <Link
        href={node.href}
        aria-label={node.label}
        draggable={false}
        onClick={(event) => {
          if (movedRef.current) {
            event.preventDefault();
            movedRef.current = false;
            return;
          }

          handleFavoriteNodeClick(event, node);
        }}
        className={`flex h-[64px] w-[64px] cursor-grab select-none flex-col items-center justify-center gap-0.5 rounded-full border ${tone.node} bg-[radial-gradient(circle_at_42%_32%,rgba(255,255,255,0.16),transparent_38%)] text-center backdrop-blur-xl active:cursor-grabbing`}
        style={{
          transform: `translate(-50%, -50%) scale(${scale})`,
          boxShadow: `0 ${10 + depth * 10}px ${22 + depth * 16}px rgba(0,0,0,0.25), 0 0 ${12 + depth * 14}px rgba(125,211,252,0.16)`,
        }}
      >
        <FavoriteFileGlyph node={node} />
        <span className="max-w-[4.8em] text-[10px] font-extrabold leading-[1.05] drop-shadow">
          {node.label}
        </span>
      </Link>
    </motion.div>
  );
}

function FavoriteOrbitField({
  nodes,
  nodeOffsets,
  graphSize,
  orbitTime,
}: {
  nodes: BusinessNode[];
  nodeOffsets: Record<string, NodeOffset>;
  graphSize: GraphSize;
  orbitTime: number;
}) {
  const orbitNodes = nodes.filter((node) => node.orbit);
  const centerNode = nodes.find((node) => node.id === "favorites");
  const centerOffset = centerNode ? nodeOffsets[centerNode.id] || { x: 0, y: 0 } : { x: 0, y: 0 };
  const centerPoint = {
    x: (centerNode?.x ?? 50) + (centerOffset.x / graphSize.width) * 100,
    y: (centerNode?.y ?? 50) + (centerOffset.y / graphSize.height) * 100,
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-[5]">
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <ellipse
          cx="50"
          cy="50"
          rx="34"
          ry="21"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="0.35"
          strokeDasharray="1 3"
        />
        <ellipse
          cx="50"
          cy="50"
          rx="39"
          ry="24"
          fill="none"
          stroke="rgba(125,211,252,0.14)"
          strokeWidth="0.28"
          strokeDasharray="0.8 4"
        />

        {orbitNodes.map((node) => {
          if (!node.orbit) return null;
          const point = buildOrbitPointAt(node.orbit, { width: 100, height: 100 }, orbitTime);
          const lineOpacity = 0.22 + ((point.scale - 0.76) / 0.36) * 0.34;
          const offset = nodeOffsets[node.id] || { x: 0, y: 0 };
          const endPoint = {
            x: 50 + point.x + (offset.x / graphSize.width) * 100,
            y: 50 + point.y + (offset.y / graphSize.height) * 100,
          };

          return (
            <g key={`favorite-line-${node.id}`}>
              <line
                x1={centerPoint.x}
                y1={centerPoint.y}
                x2={endPoint.x}
                y2={endPoint.y}
                opacity={lineOpacity}
                stroke="rgba(180,220,255,0.72)"
                strokeWidth="0.45"
                strokeLinecap="round"
              />
              <circle
                cx={endPoint.x}
                cy={endPoint.y}
                r="0.72"
                fill="rgba(180,220,255,0.78)"
                opacity={lineOpacity}
              />
            </g>
          );
        })}
      </svg>

      {FAVORITES_SATELLITES.map((node) => {
        const tone = TONE_CLASSES[node.tone as keyof typeof TONE_CLASSES];
        const rad = ((node.angle + (orbitTime * 360) / node.duration) * Math.PI) / 180;
        const depth = (Math.sin(rad) + 1) / 2;
        const baseX = Math.cos(rad) * node.radiusX;
        const baseY = Math.sin(rad) * node.radiusY;
        const shadowScale = node.size + 10;

        return (
          <span
            key={node.id}
            className={`absolute rounded-full border ${tone.node} shadow-lg`}
            style={{
              left: `${50 + baseX}%`,
              top: `${50 + baseY}%`,
              width: node.size,
              height: node.size,
              marginLeft: -(node.size / 2),
              marginTop: -(node.size / 2),
              opacity: 0.36 + depth * 0.48,
              transform: `scale(${0.72 + depth * 0.42})`,
              boxShadow: `0 0 ${depth * shadowScale}px rgba(125,211,252,0.34)`,
            }}
          />
        );
      })}
    </div>
  );
}

export default function PurchaseGraph({
  variant = "desktop",
  className = "",
}: {
  variant?: GraphVariant;
  className?: string;
}) {
  const graphRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [graphSize, setGraphSize] = useState<GraphSize>({ width: 1, height: 1 });
  const [nodeOffsets, setNodeOffsets] = useState<Record<string, NodeOffset>>({});
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [orbitTime, setOrbitTime] = useState(0);
  const [orbitPaused, setOrbitPaused] = useState(false);
  const compact = variant !== "desktop";
  const isFavorites = variant === "favorites";
  const nodes = isFavorites ? FAVORITES_NODES : compact ? MOBILE_NODES : DESKTOP_NODES;
  const microNodes = compact ? MOBILE_MICRO_NODES : DESKTOP_MICRO_NODES;
  const edges = isFavorites ? [] : compact ? MOBILE_EDGES : DESKTOP_EDGES;
  const nodeMap = getNodeMap(nodes);
  const rootClass = compact
    ? "h-[300px] rounded-2xl border border-white/15 bg-slate-950/72 shadow-2xl shadow-black/25 backdrop-blur-md"
    : "h-[320px]";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const el = graphRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setGraphSize({
        width: Math.max(rect.width, 1),
        height: Math.max(rect.height, 1),
      });
    };

    updateSize();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateSize);
      return () => window.removeEventListener("resize", updateSize);
    }

    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!isFavorites) return;

    const timer = window.setInterval(() => {
      setOrbitTime((current) => (orbitPaused ? current : current + 0.08));
    }, 80);

    return () => window.clearInterval(timer);
  }, [isFavorites, orbitPaused]);

  const getNodePoint = (node: BusinessNode) => {
    const offset = nodeOffsets[node.id] || { x: 0, y: 0 };
    return {
      x: node.x + (offset.x / graphSize.width) * 100,
      y: node.y + (offset.y / graphSize.height) * 100,
    };
  };

  const handleNodeDragMove = (id: string, offset: NodeOffset) => {
    setNodeOffsets((prev) => ({
      ...prev,
      [id]: offset,
    }));
  };

  const handleNodeDragDone = (id: string) => {
    setNodeOffsets((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleGraphPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isFavorites || !mounted) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const pointerX = ((event.clientX - rect.left) / rect.width) * 100;
    const pointerY = ((event.clientY - rect.top) / rect.height) * 100;

    const isNearFavoriteNode = nodes.some((node) => {
      const offset = nodeOffsets[node.id] || { x: 0, y: 0 };
      let point = {
        x: node.x + (offset.x / graphSize.width) * 100,
        y: node.y + (offset.y / graphSize.height) * 100,
      };

      if (node.orbit) {
        const orbitPoint = buildOrbitPointAt(node.orbit, { width: 100, height: 100 }, orbitTime);
        point = {
          x: 50 + orbitPoint.x + (offset.x / graphSize.width) * 100,
          y: 50 + orbitPoint.y + (offset.y / graphSize.height) * 100,
        };
      }

      const dx = ((pointerX - point.x) / 100) * rect.width;
      const dy = ((pointerY - point.y) / 100) * rect.height;
      return Math.hypot(dx, dy) < (node.size === "center" ? 48 : 38);
    });

    setOrbitPaused(isNearFavoriteNode);
  };

  return (
    <div
      ref={graphRef}
      onPointerMove={handleGraphPointerMove}
      onPointerLeave={() => {
        if (isFavorites) setOrbitPaused(false);
      }}
      className={`relative ${compact ? "overflow-hidden" : "overflow-visible"} ${rootClass} ${className}`}
    >
      <div
        className={
          compact
            ? "absolute inset-0 bg-[radial-gradient(circle_at_45%_48%,rgba(250,204,21,0.14),transparent_25%),radial-gradient(circle_at_72%_30%,rgba(56,189,248,0.12),transparent_28%),radial-gradient(circle_at_20%_68%,rgba(255,255,255,0.09),transparent_32%)]"
            : "pointer-events-none absolute -inset-8 bg-[radial-gradient(ellipse_at_56%_52%,rgba(0,0,0,0.34)_0%,rgba(0,0,0,0.24)_34%,rgba(0,0,0,0.10)_62%,transparent_82%)]"
        }
      />

      {isFavorites && mounted && (
        <FavoriteOrbitField
          nodes={nodes}
          nodeOffsets={nodeOffsets}
          graphSize={graphSize}
          orbitTime={orbitTime}
        />
      )}
      <div
        className={
          compact
            ? "absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.08),transparent_28%,rgba(255,255,255,0.04)_62%,transparent)]"
            : "hidden"
        }
      />

      <svg
        className={`absolute inset-0 h-full w-full ${compact ? "overflow-hidden" : "overflow-visible"}`}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <filter id={`graph-glow-${variant}`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="1.3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {(compact ? microNodes : []).map((node, index) => (
          <motion.circle
            key={`micro-${index}`}
            cx={node.x}
            cy={node.y}
            r={node.r}
            fill={microFill(node.tone)}
            initial={{ opacity: 0.25 }}
            animate={{ opacity: [0.28, 0.82, 0.36] }}
            transition={{
              duration: 4 + (index % 5),
              delay: node.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}

        {microNodes.slice(0, 0).map((node, index) => {
          const next = microNodes[(index * 7 + 13) % microNodes.length];
          return (
            <line
              key={`micro-edge-${index}`}
              x1={node.x}
              y1={node.y}
              x2={next.x}
              y2={next.y}
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="0.11"
            />
          );
        })}

        {edges.map((edge, index) => {
          const a = nodeMap.get(edge.from);
          const b = nodeMap.get(edge.to);
          if (!a || !b) return null;
          const isDirect = edge.kind === "direct";
          const isDesktopEdge = !compact && !isFavorites;
          const isActiveDesktopEdge =
            isDesktopEdge &&
            !!hoveredNodeId &&
            (hoveredNodeId === edge.from || hoveredNodeId === edge.to || hoveredNodeId === "home");
          const start = getNodePoint(a);
          const end = getNodePoint(b);
          const path = `M ${stableNumber(start.x)} ${stableNumber(start.y)} L ${stableNumber(
            end.x
          )} ${stableNumber(end.y)}`;
          if (isDesktopEdge) {
            return (
              <g key={`${edge.from}-${edge.to}-${edge.kind || "edge"}`}>
                <motion.path
                  d={path}
                  fill="none"
                  stroke="rgba(255,255,255,0.72)"
                  strokeWidth={isActiveDesktopEdge ? 0.42 : 0.24}
                  strokeLinecap="round"
                  opacity={isActiveDesktopEdge ? 0.72 : 0.28}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                />
              </g>
            );
          }

          return (
            <g key={`${edge.from}-${edge.to}-${edge.kind || "edge"}`}>
              <path
                d={path}
                fill="none"
                stroke={
                  isDirect
                    ? "rgba(255,255,255,0.14)"
                    : compact
                      ? "rgba(255,255,255,0.28)"
                      : "rgba(255,255,255,0.28)"
                }
                strokeWidth={isDirect ? (compact ? 0.2 : 0.18) : compact ? 0.36 : 0.24}
              />
              <motion.path
                d={path}
                fill="none"
                stroke={
                  isDirect
                    ? "rgba(255,255,255,0.35)"
                    : index % 3 === 0
                      ? compact
                        ? "rgba(250,204,21,0.72)"
                        : "rgba(250,204,21,0.64)"
                      : compact
                        ? "rgba(125,211,252,0.56)"
                        : "rgba(125,211,252,0.52)"
                }
                strokeWidth={isDirect ? (compact ? 0.22 : 0.2) : compact ? 0.42 : 0.34}
                strokeDasharray={isDirect ? "0.6 7" : "1 8"}
                strokeLinecap="round"
                filter={`url(#graph-glow-${variant})`}
                animate={{ strokeDashoffset: [0, isDirect ? -12 : -18] }}
                transition={{
                  duration: (isDirect ? 5.5 : 3.8) + (index % 4),
                  repeat: Infinity,
                  ease: "linear",
                }}
              />
            </g>
          );
        })}
      </svg>

      <div className="absolute left-3 top-3 z-10 rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[10px] font-bold text-white/65 backdrop-blur-md">
        {isFavorites ? "收藏星链" : compact ? "产品星链" : "业务星链"}
      </div>

      {nodes
        .filter((node) => !isFavorites || !node.orbit)
        .map((node) => (
          <GraphNode
            key={node.id}
            node={node}
            compact={compact}
            graphSize={graphSize}
            favoriteFileMode={isFavorites}
            onHoverChange={isFavorites ? setOrbitPaused : undefined}
            onHoverNodeChange={!compact && !isFavorites ? setHoveredNodeId : undefined}
            onDragMove={handleNodeDragMove}
            onDragDone={handleNodeDragDone}
          />
        ))}

      {isFavorites &&
        mounted &&
        nodes
          .filter((node) => node.orbit)
          .map((node) => {
            if (!node.orbit) return null;
            const orbitPoint = buildOrbitPointAt(
              node.orbit,
              { width: 100, height: 100 },
              orbitTime
            );
            const point = {
              x: 50 + orbitPoint.x,
              y: 50 + orbitPoint.y,
            };

            return (
              <FavoriteOrbitNode
                key={node.id}
                node={node}
                point={point}
                scale={orbitPoint.scale}
                opacity={orbitPoint.opacity}
                zIndex={orbitPoint.zIndex}
                onHoverChange={setOrbitPaused}
                onDragMove={handleNodeDragMove}
                onDragDone={handleNodeDragDone}
                orbitTime={orbitTime}
              />
            );
          })}

      <div
        className={`absolute z-10 text-white/55 ${
          compact
            ? "bottom-3 left-3 right-3 text-center text-[10px]"
            : "bottom-4 left-5 text-[11px]"
        }`}
      >
        {isFavorites
          ? "收藏 · 复制 · 报价单 · 报价清单 · PWA"
          : compact
            ? "一级目录 · 二级产品 · 筛选入口"
            : "价格 · 产品 · 重量 · 标准 · 行情"}
      </div>
    </div>
  );
}
