// src/components/common/WarehouseMapButton.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LocateFixed, MapPin, MousePointerClick, Route, X } from "lucide-react";
import { calculateDistance } from "@/lib/logistics";

type AMapEvent = { lnglat?: { lng?: number; lat?: number } };
type AMapMap = {
  resize: () => void;
  destroy: () => void;
  on: (event: string, handler: (e: AMapEvent) => void) => void;
  setCenter: (pos: [number, number]) => void;
  setZoom: (zoom: number) => void;
  setFitView: (
    overlays: unknown[],
    immediate?: boolean,
    padding?: [number, number, number, number]
  ) => void;
};
type AMapMarker = {
  setPosition: (pos: [number, number]) => void;
};
type AMapPolyline = {
  setPath: (path: [number, number][]) => void;
};
type AMapGeolocation = {
  getCurrentPosition: (
    cb: (
      status: string,
      result: { position?: { lat?: number; lng?: number }; message?: string }
    ) => void
  ) => void;
};
type AMapCitySearch = {
  getLocalCity: (
    cb: (status: string, result: { rectangle?: string; message?: string }) => void
  ) => void;
};
declare const AMap: {
  Map: new (el: HTMLDivElement, options: Record<string, unknown>) => AMapMap;
  Marker: new (options: Record<string, unknown>) => AMapMarker;
  Polyline: new (options: Record<string, unknown>) => AMapPolyline;
  Geolocation: new (options: Record<string, unknown>) => AMapGeolocation;
  CitySearch: new () => AMapCitySearch;
  plugin: (name: string, cb: () => void) => void;
};

type Props = {
  warehouseName?: string | null;
  warehouseLat?: number | null;
  warehouseLng?: number | null;
  userLat?: number | null;
  userLng?: number | null;
  title?: string;
};

function n(v: unknown) {
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

function isValidCoord(lat: number | null, lng: number | null) {
  if (lat == null || lng == null) return false;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) return false;
  return true;
}

export default function WarehouseMapButton(props: Props) {
  const { warehouseName = "仓库", warehouseLat, warehouseLng, userLat, userLng, title } = props;

  const whLat = n(warehouseLat);
  const whLng = n(warehouseLng);
  const disabled = whLat == null || whLng == null;

  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [uLat, setULat] = useState<number | null>(n(userLat));
  const [uLng, setULng] = useState<number | null>(n(userLng));
  const [locErr, setLocErr] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [amapLocatePending, setAmapLocatePending] = useState(false);
  const locateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const locateResolvedRef = useRef(false);

  const mapRef = useRef<AMapMap | null>(null);
  const whMarkerRef = useRef<AMapMarker | null>(null);
  const uMarkerRef = useRef<AMapMarker | null>(null);
  const polylineRef = useRef<AMapPolyline | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  const JS_KEY = process.env.NEXT_PUBLIC_AMAP_KEY;

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);
  useEffect(() => {
    return () => {
      if (locateTimeoutRef.current) {
        clearTimeout(locateTimeoutRef.current);
        locateTimeoutRef.current = null;
      }
    };
  }, []);

  // 如果父组件后来传入了 userLat/userLng（可选），同步一下
  useEffect(() => {
    const lat = n(userLat);
    const lng = n(userLng);
    if (lat != null && lng != null) {
      setULat(lat);
      setULng(lng);
    }
  }, [userLat, userLng]);

  // 1) SDK 加载
  useEffect(() => {
    if (typeof window === "undefined" || !open || !JS_KEY) return;
    const win = window as Window & { _amap_loaded?: boolean };
    if (win._amap_loaded) {
      setLoaded(true);
      return;
    }
    const script = document.createElement("script");
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${JS_KEY}`;
    script.async = true;
    script.onload = () => {
      (window as Window & { _amap_loaded?: boolean })._amap_loaded = true;
      setLoaded(true);
    };
    document.body.appendChild(script);
  }, [open, JS_KEY]);

  // 2) 初始化地图
  useEffect(() => {
    if (!open || !loaded || !mapContainerRef.current || typeof AMap === "undefined") return;
    if (whLat == null || whLng == null) return;

    if (mapRef.current) {
      setTimeout(() => mapRef.current?.resize(), 100);
      return;
    }

    const map = new AMap.Map(mapContainerRef.current, {
      zoom: 12,
      center: [whLng, whLat],
      viewMode: "2D",
    });
    mapRef.current = map;

    // 仓库 marker
    whMarkerRef.current = new AMap.Marker({
      position: [whLng, whLat],
      map,
      anchor: "bottom-center",
      content: `
        <div style="display:flex;flex-direction:column;align-items:center;">
          <div style="background:#ef4444;color:#fff;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:bold;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.2);border:1.5px solid #fff;margin-bottom:4px;">
            ${warehouseName}
          </div>
          <div style="width:10px;height:10px;background:#ef4444;border-radius:50%;border:2px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,0.3);"></div>
        </div>
      `,
    });

    map.on("click", (e) => {
      if (locateTimeoutRef.current) {
        clearTimeout(locateTimeoutRef.current);
        locateTimeoutRef.current = null;
      }
      locateResolvedRef.current = true;
      setLocating(false);
      setLocErr("已手动选择位置");
      const lat = n(e.lnglat?.lat);
      const lng = n(e.lnglat?.lng);
      if (lat != null && lng != null) {
        setULat(lat);
        setULng(lng);
      }
    });

    setTimeout(() => map.resize(), 150);

    return () => {
      if (mapRef.current) {
        mapRef.current.destroy();
        mapRef.current = null;
      }
      whMarkerRef.current = null;
      uMarkerRef.current = null;
      polylineRef.current = null;
    };
  }, [open, loaded, whLat, whLng, warehouseName]);

  // ✅ 关键：定位必须在“用户点击”里触发，很多环境 effect 会被拦截
  const handleLocate = useCallback(() => {
    setLocErr(null);

    if (typeof window === "undefined") return;
    if (!navigator.geolocation) {
      setLocErr("当前浏览器不支持定位");
      return;
    }

    locateResolvedRef.current = false;
    if (locateTimeoutRef.current) {
      clearTimeout(locateTimeoutRef.current);
      locateTimeoutRef.current = null;
    }
    setLocating(true);
    locateTimeoutRef.current = setTimeout(() => {
      setLocating(false);
      setAmapLocatePending(true);
      setLocErr("定位超时，尝试使用高德定位");
    }, 7000);

    if (open && loaded && typeof AMap !== "undefined") {
      try {
        AMap.plugin("AMap.Geolocation", () => {
          const geo = new AMap.Geolocation({
            enableHighAccuracy: true,
            timeout: 8000,
            maximumAge: 120000,
          });
          geo.getCurrentPosition((status, result) => {
            if (locateResolvedRef.current) return;
            if (status === "complete") {
              const lat = n(result?.position?.lat);
              const lng = n(result?.position?.lng);
              if (!isValidCoord(lat, lng)) {
                setLocErr("定位返回无效坐标");
              } else {
                setULat(lat);
                setULng(lng);
                setLocErr(null);
              }
              locateResolvedRef.current = true;
              if (locateTimeoutRef.current) {
                clearTimeout(locateTimeoutRef.current);
                locateTimeoutRef.current = null;
              }
              setLocating(false);
            }
          });
        });
      } catch {}
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (locateResolvedRef.current) return;
        if (locateTimeoutRef.current) {
          clearTimeout(locateTimeoutRef.current);
          locateTimeoutRef.current = null;
        }
        setLocating(false);
        const lat = n(pos?.coords?.latitude);
        const lng = n(pos?.coords?.longitude);
        if (!isValidCoord(lat, lng)) {
          setLocErr("定位返回无效坐标");
          return;
        }
        setULat(lat);
        setULng(lng);
        locateResolvedRef.current = true;
      },
      (err) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (locateResolvedRef.current) return;
            if (locateTimeoutRef.current) {
              clearTimeout(locateTimeoutRef.current);
              locateTimeoutRef.current = null;
            }
            setLocating(false);
            const lat = n(pos?.coords?.latitude);
            const lng = n(pos?.coords?.longitude);
            if (!isValidCoord(lat, lng)) {
              setLocErr("定位返回无效坐标");
              return;
            }
            setULat(lat);
            setULng(lng);
            locateResolvedRef.current = true;
          },
          () => {
            if (locateResolvedRef.current) return;
            if (locateTimeoutRef.current) {
              clearTimeout(locateTimeoutRef.current);
              locateTimeoutRef.current = null;
            }
            setAmapLocatePending(true);
            setLocating(false);
            const message =
              err && typeof err === "object" && "message" in err
                ? String((err as { message?: unknown }).message)
                : "定位失败/未授权";
            setLocErr(message);
          },
          { enableHighAccuracy: false, timeout: 6000, maximumAge: 300_000 }
        );
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60_000 }
    );
  }, [loaded, open]);

  // 3) 更新用户位置 + 绘制连线
  useEffect(() => {
    if (!mapRef.current || !open || !loaded) return;
    if (whLat == null || whLng == null) return;
    if (uLat == null || uLng == null) return;

    const map = mapRef.current;

    // 用户 marker
    if (uMarkerRef.current) {
      uMarkerRef.current.setPosition([uLng, uLat]);
    } else {
      uMarkerRef.current = new AMap.Marker({
        position: [uLng, uLat],
        map,
        anchor: "top-center",
        content: `
          <div style="display:flex;flex-direction:column;align-items:center;">
            <div style="width:10px;height:10px;background:#2563eb;border-radius:50%;border:2px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,0.3);margin-bottom:4px;"></div>
            <div style="background:#2563eb;color:#fff;padding:2px 8px;border-radius:999px;font-size:11px;white-space:nowrap;box-shadow:0 4px 12px rgba(37,99,235,0.15);border:1px solid #fff;">
              您的位置
            </div>
          </div>
        `,
      });
    }

    // 直线
    if (polylineRef.current) {
      polylineRef.current.setPath([
        [uLng, uLat],
        [whLng, whLat],
      ]);
    } else {
      polylineRef.current = new AMap.Polyline({
        path: [
          [uLng, uLat],
          [whLng, whLat],
        ],
        strokeColor: "#2563eb",
        strokeOpacity: 0.5,
        strokeWeight: 3,
        strokeStyle: "dashed",
        strokeDasharray: [10, 5],
        lineJoin: "round",
        map,
        zIndex: 50,
      });
    }

    const dist = calculateDistance(uLat, uLng, whLat, whLng);
    if (dist < 800) {
      try {
        map.setFitView(
          [whMarkerRef.current, uMarkerRef.current, polylineRef.current].filter(Boolean),
          false,
          [100, 100, 100, 100]
        );
      } catch {}
    } else {
      map.setCenter([whLng, whLat]);
      map.setZoom(12);
    }
  }, [uLat, uLng, whLat, whLng, loaded, open]);

  useEffect(() => {
    if (!open) return;
    if (!isValidCoord(uLat, uLng)) {
      handleLocate();
    }
  }, [open, uLat, uLng, handleLocate]);

  useEffect(() => {
    if (!amapLocatePending) return;
    if (!open || !loaded || typeof AMap === "undefined") return;
    if (isValidCoord(uLat, uLng)) return;

    setAmapLocatePending(false);
    setLocating(true);

    try {
      AMap.plugin("AMap.Geolocation", () => {
        const geo = new AMap.Geolocation({
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 120000,
        });
        geo.getCurrentPosition((status, result) => {
          if (status === "complete") {
            const lat = n(result?.position?.lat);
            const lng = n(result?.position?.lng);
            if (!isValidCoord(lat, lng)) {
              setLocErr("定位返回无效坐标");
            } else {
              setULat(lat);
              setULng(lng);
              setLocErr(null);
            }
            setLocating(false);
            return;
          }

          try {
            AMap.plugin("AMap.CitySearch", () => {
              const citySearch = new AMap.CitySearch();
              citySearch.getLocalCity((s, r) => {
                setLocating(false);
                if (s === "complete" && r && r.rectangle) {
                  const rect = String(r.rectangle || "");
                  const parts = rect.split(";");
                  if (parts.length === 2) {
                    const [aLng, aLat] = parts[0].split(",").map((v) => Number(v));
                    const [bLng, bLat] = parts[1].split(",").map((v) => Number(v));
                    const lat = (aLat + bLat) / 2;
                    const lng = (aLng + bLng) / 2;
                    if (isValidCoord(lat, lng)) {
                      setULat(lat);
                      setULng(lng);
                      setLocErr("已使用城市级定位，距离为粗略估算");
                      return;
                    }
                  }
                }
                setLocErr(r?.message || result?.message || "定位失败/未授权");
              });
            });
          } catch {
            setLocating(false);
            setLocErr(result?.message || "定位失败/未授权");
          }
        });
      });
    } catch {
      setLocating(false);
      setLocErr("定位失败/未授权");
    }
  }, [amapLocatePending, open, loaded, uLat, uLng]);

  useEffect(() => {
    if (!open || !loaded || typeof AMap === "undefined") return;
    if (isValidCoord(uLat, uLng)) return;

    try {
      AMap.plugin("AMap.CitySearch", () => {
        const citySearch = new AMap.CitySearch();
        citySearch.getLocalCity((s, r) => {
          if (s === "complete" && r && r.rectangle) {
            const rect = String(r.rectangle || "");
            const parts = rect.split(";");
            if (parts.length === 2) {
              const [aLng, aLat] = parts[0].split(",").map((v) => Number(v));
              const [bLng, bLat] = parts[1].split(",").map((v) => Number(v));
              const lat = (aLat + bLat) / 2;
              const lng = (aLng + bLng) / 2;
              if (isValidCoord(lat, lng)) {
                setULat(lat);
                setULng(lng);
                setLocErr("已使用城市级定位，距离为粗略估算");
              }
            }
          }
        });
      });
    } catch {}
  }, [open, loaded, uLat, uLng]);

  const displayKm = useMemo(() => {
    if (!isValidCoord(whLat, whLng) || !isValidCoord(uLat, uLng)) return null;
    return calculateDistance(uLat, uLng, whLat, whLng);
  }, [whLat, whLng, uLat, uLng]);

  const modalContent = (
    <>
      <div className="fixed inset-0 z-[9999] flex flex-col bg-white sm:inset-6 sm:rounded-2xl sm:shadow-2xl sm:max-w-6xl sm:mx-auto sm:h-[90vh] overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b px-5 py-4">
          <h3 className="text-lg font-bold text-gray-900 leading-none">{title || "仓库位置"}</h3>
          <button
            onClick={() => setOpen(false)}
            className="p-2 hover:bg-gray-100 rounded-full transition"
          >
            <X className="h-6 w-6 text-gray-400" />
          </button>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-4 border-b bg-gray-50/50 px-5 py-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className="text-gray-500">
              对应仓库: <span className="font-bold text-gray-900">{warehouseName}</span>
            </span>

            <button
              onClick={handleLocate}
              className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 shadow-sm"
            >
              <LocateFixed className="h-3 w-3" /> {locating ? "定位中…" : "我的位置"}
            </button>

            <div className="inline-flex items-center gap-1 rounded-full bg-white border border-gray-200 px-3 py-1 text-xs font-medium text-gray-500 shadow-sm">
              <MousePointerClick className="h-3.5 w-3.5" /> 点地图重选位置
            </div>
          </div>

          {displayKm != null && (
            <div className="flex shrink-0 items-center gap-1.5 text-sm sm:text-base text-blue-700 font-bold bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-100">
              <Route className="h-4 w-4" />
              <span>
                {displayKm > 1000 ? "距离较远 " : "计算距离约 "}
                {displayKm.toFixed(1)} km
              </span>
            </div>
          )}
        </div>

        {locErr ? (
          <div className="px-5 py-2 text-xs text-amber-700 bg-amber-50 border-b border-amber-100">
            {locErr}（提示：要显示“我的位置”，需要浏览器允许定位；线上建议
            HTTPS；内置浏览器可能拦截）
          </div>
        ) : null}

        <div className="relative flex-1 bg-gray-100 min-h-0">
          {!loaded && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-gray-50 text-gray-400">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent mb-2" />
              <p className="text-sm font-medium">正在开启智能地图...</p>
            </div>
          )}
          <div ref={mapContainerRef} className="h-full w-full" />
        </div>

        <div className="border-t px-5 py-2.5 bg-white text-[11px] text-gray-400 text-center italic">
          * 提示：蓝色虚线连接两个地理坐标点。
        </div>
      </div>

      <div
        className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-[2px] hidden sm:block"
        onClick={() => setOpen(false)}
      />
    </>
  );

  if (disabled) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          // ✅ 关键：在用户点击事件里触发定位（更稳）
          handleLocate();
          setOpen(true);
        }}
        className="p-2 rounded-full hover:bg-gray-100 transition text-gray-600"
        title={title || "仓库位置"}
      >
        <MapPin className="h-5 w-5" />
      </button>

      {open && mounted && createPortal(modalContent, document.body)}
    </>
  );
}
