// src/components/common/MapPicker.tsx
"use client";

import { useEffect, useRef, useState } from "react";

// 避免 TS 报错
type AMapEvent = { lnglat: { lng: number; lat: number } };
type AMapMarker = {
  setPosition: (pos: [number, number]) => void;
  on: (event: string, handler: (e: AMapEvent) => void) => void;
};
type AMapMap = {
  resize: () => void;
  destroy: () => void;
  on: (event: string, handler: (e: AMapEvent) => void) => void;
  add: (marker: AMapMarker) => void;
  setCenter: (pos: [number, number]) => void;
  setZoom: (zoom: number) => void;
};
declare const AMap: {
  Map: new (el: HTMLDivElement, options: Record<string, unknown>) => AMapMap;
  Marker: new (options: Record<string, unknown>) => AMapMarker;
};

type MapPickerProps = {
  visible: boolean;
  onClose: () => void;
  onSelect: (lat: number, lng: number) => void;
  onAddressChange?: (address: string) => void;
};

export default function MapPicker({ visible, onClose, onSelect, onAddressChange }: MapPickerProps) {
  // --- Refs ---
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<AMapMap | null>(null);
  const markerRef = useRef<AMapMarker | null>(null);

  // 关键：使用 Ref 存储回调函数，打破 useEffect 的依赖链，防止地图重置
  const onSelectRef = useRef(onSelect);
  const onAddressChangeRef = useRef(onAddressChange);

  // --- State ---
  const [loaded, setLoaded] = useState(false); // JS SDK 是否加载完成
  const [keyword, setKeyword] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<
    {
      location?: string;
      name?: string;
      pname?: string;
      cityname?: string;
      adname?: string;
      address?: string;
    }[]
  >([]);

  // --- Keys (安全修改：仅从环境变量读取) ---
  const JS_KEY = process.env.NEXT_PUBLIC_AMAP_KEY;
  const REST_KEY = process.env.NEXT_PUBLIC_AMAP_REST_KEY;

  // 0. 检查 Key 是否存在 (仅开发环境提示)
  useEffect(() => {
    if (visible && (!JS_KEY || !REST_KEY)) {
      console.error("❌ [MapPicker] 未找到高德地图 Key，请检查 .env.local 文件并重启开发服务器。");
    }
  }, [visible, JS_KEY, REST_KEY]);

  // 1. 保持 Ref 中的回调是最新的
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    onAddressChangeRef.current = onAddressChange;
  }, [onAddressChange]);

  // 2. 加载高德 JS SDK (只执行一次)
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!JS_KEY) return; // 如果没有 Key，不执行加载

    // 如果已经加载过，直接标记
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
    script.onerror = () => {
      console.error("高德 JS API 加载失败");
    };
    document.body.appendChild(script);
  }, [JS_KEY]);

  // 3. 初始化地图
  // 注意：依赖项只有 visible 和 loaded，绝对不要加 onSelect
  useEffect(() => {
    if (!visible || !loaded || !mapContainerRef.current) return;

    // 如果地图已存在，Resize 一下即可
    if (mapRef.current) {
      mapRef.current.resize();
      return;
    }

    if (typeof AMap === "undefined") return;

    try {
      // 创建地图实例
      const map = new AMap.Map(mapContainerRef.current, {
        zoom: 11,
        center: [117.3, 38.93], // 初始中心
        viewMode: "2D",
      });

      mapRef.current = map;

      // 绑定点击地图事件
      map.on("click", (e) => {
        const { lng, lat } = e.lnglat;
        updatePosition(lng, lat, false); // false = 点击地图，不属于拖拽
      });
    } catch (e) {
      console.error("地图初始化失败:", e);
    }

    // 只有当组件卸载或 visible 关闭时才销毁
    return () => {
      if (mapRef.current) {
        mapRef.current.destroy();
        mapRef.current = null;
        markerRef.current = null;
        setResults([]);
        setKeyword("");
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, loaded]);

  /* --------------------------------------------------------
   * 核心逻辑：更新位置 (大头针 + 回调 + 逆地理)
   * isDrag: 如果是拖拽触发的，就不要重新 setCenter，体验更好
   * ------------------------------------------------------ */
  const updatePosition = (lng: number, lat: number, isDrag: boolean) => {
    const map = mapRef.current;
    if (!map) return;

    // 1. 移动或创建 Marker
    if (markerRef.current) {
      markerRef.current.setPosition([lng, lat]);
    } else {
      const mk = new AMap.Marker({
        position: [lng, lat],
        draggable: true,
        cursor: "move",
      });

      // 绑定拖拽结束事件
      mk.on("dragend", (evt) => {
        const { lng: dlng, lat: dlat } = evt.lnglat;
        // 递归调用自己，传入 true 表示是拖拽行为
        updatePosition(dlng, dlat, true);
      });

      map.add(mk);
      markerRef.current = mk;
    }

    // 2. 如果不是拖拽的，自动将地图中心移过去
    if (!isDrag) {
      map.setCenter([lng, lat]);
    }

    // 3. 触发外部回调 (使用 Ref)
    if (onSelectRef.current) {
      onSelectRef.current(lat, lng);
    }

    // 4. 获取地址文字
    fetchRegeo(lng, lat);
  };

  /* --------------------------------------------------------
   * 逆地理编码
   * ------------------------------------------------------ */
  const fetchRegeo = async (lng: number, lat: number) => {
    if (!REST_KEY || !onAddressChangeRef.current) return;
    try {
      const res = await fetch(
        `https://restapi.amap.com/v3/geocode/regeo?location=${lng},${lat}&key=${REST_KEY}`
      );
      const data = await res.json();
      if (data.status === "1" && data.regeocode) {
        onAddressChangeRef.current(data.regeocode.formatted_address);
      }
    } catch (err) {
      console.error(err);
    }
  };

  /* --------------------------------------------------------
   * 搜索功能
   * ------------------------------------------------------ */
  const handleSearch = async () => {
    if (searching || !keyword.trim()) return;

    try {
      setSearching(true);
      setResults([]);

      const url = `https://restapi.amap.com/v3/place/text?keywords=${encodeURIComponent(
        keyword.trim()
      )}&city=全国&key=${REST_KEY}`;

      const res = await fetch(url);
      const data = await res.json();

      if (data.status === "1" && data.pois && data.pois.length > 0) {
        setResults(data.pois);
      } else {
        alert("未找到该位置，请尝试更详细的地址");
      }
    } catch (err) {
      console.error("搜索出错", err);
      alert("搜索出错，请检查网络");
    } finally {
      setSearching(false);
    }
  };

  // 点击搜索结果
  const handleResultClick = (item: {
    location?: string;
    name?: string;
    pname?: string;
    cityname?: string;
    adname?: string;
    address?: string;
  }) => {
    if (!item.location) return;
    const [lngStr, latStr] = item.location.split(",");
    const lng = parseFloat(lngStr);
    const lat = parseFloat(latStr);

    if (!isNaN(lng) && !isNaN(lat)) {
      updatePosition(lng, lat, false);
      mapRef.current?.setZoom(16); // 选中后放大地图
      setResults([]); // 关闭下拉列表
    }
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="flex h-[85vh] w-[95%] max-w-[900px] flex-col overflow-hidden rounded-xl bg-white shadow-2xl md:h-[600px]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b px-4 py-3 bg-gray-50">
          <h3 className="text-base font-bold text-gray-800">选择位置</h3>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-200 hover:text-gray-600 transition-all"
          >
            ✕
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative shrink-0 border-b p-3">
          <div className="flex gap-2">
            <input
              className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
              placeholder="请输入地址 / 小区 / 厂家名称..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
            <button
              onClick={handleSearch}
              disabled={searching}
              className={`min-w-[80px] rounded-md px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors ${
                searching ? "bg-blue-400 cursor-wait" : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              {searching ? "搜索中" : "搜索"}
            </button>
          </div>

          {/* 搜索结果下拉浮层 */}
          {results.length > 0 && (
            <div className="absolute left-3 right-3 top-[calc(100%+4px)] z-20 max-h-60 overflow-y-auto rounded-md border border-gray-200 bg-white shadow-xl">
              {results.map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => handleResultClick(item)}
                  className="cursor-pointer border-b px-4 py-3 last:border-0 hover:bg-blue-50 transition-colors"
                >
                  <div className="font-medium text-gray-900 text-sm">{item.name}</div>
                  <div className="mt-1 truncate text-xs text-gray-500">
                    {item.pname}
                    {item.cityname}
                    {item.adname}
                    {item.address}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Map Area */}
        <div className="relative flex-1 bg-gray-100 w-full min-h-0">
          {!loaded && (
            <div className="absolute inset-0 flex items-center justify-center text-gray-500 z-10 bg-gray-50">
              <div className="flex flex-col items-center gap-2">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent"></div>
                <span className="text-sm">地图加载中...</span>
              </div>
            </div>
          )}
          <div ref={mapContainerRef} className="h-full w-full" />
        </div>

        {/* Footer */}
        <div className="flex shrink-0 justify-end gap-3 border-t bg-gray-50 px-4 py-3">
          <button
            onClick={onClose}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700 shadow-sm hover:bg-gray-50"
          >
            取消
          </button>
          <button
            onClick={onClose}
            className="rounded-md bg-blue-600 px-6 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            确认位置
          </button>
        </div>
      </div>
    </div>
  );
}
