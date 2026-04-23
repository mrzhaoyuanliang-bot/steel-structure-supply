// 虚拟滚动组件
"use client";

import React, { forwardRef, useImperativeHandle, useEffect, useRef, useState } from "react";
import { useVirtualScroll, useLazyImage, usePerformanceMonitor } from "@/hooks/usePerformance";

interface VirtualScrollProps<T> {
  items: T[];
  itemHeight: number | ((index: number) => number);
  height: number;
  width?: string | number;
  className?: string;
  overscan?: number;
  renderItem: (item: T, index: number, style: React.CSSProperties) => React.ReactNode;
  onScroll?: (scrollTop: number) => void;
  estimatedItemHeight?: number;
}

export interface VirtualScrollRef {
  scrollToIndex: (index: number, align?: "start" | "center" | "end") => void;
  scrollToTop: (scrollTop: number) => void;
  getVisibleRange: () => { start: number; end: number };
}

export const VirtualList = forwardRef<VirtualScrollRef, VirtualScrollProps<unknown>>(
  (
    {
      items,
      itemHeight,
      height,
      width = "100%",
      className = "",
      overscan = 5,
      renderItem,
      onScroll,
      estimatedItemHeight = 50,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const spacerBeforeRef = useRef<HTMLDivElement>(null);
    const spacerAfterRef = useRef<HTMLDivElement>(null);

    const {
      containerRef: virtualRef,
      visibleItems,
      totalHeight,
      startIndex,
      endIndex,
      handleScroll,
    } = useVirtualScroll(items, itemHeight, height, overscan);

    // 合并refs
    useEffect(() => {
      if (containerRef.current && virtualRef.current) {
        virtualRef.current = containerRef.current;
      }
    }, [virtualRef]);

    // 暴露方法给父组件
    useImperativeHandle(
      ref,
      () => ({
        scrollToIndex: (index: number, align: "start" | "center" | "end" = "start") => {
          if (!containerRef.current) return;

          let targetScrollTop = 0;

          if (typeof itemHeight === "number") {
            targetScrollTop = index * itemHeight;
          } else {
            // 计算动态高度
            let accumulatedHeight = 0;
            for (let i = 0; i < index; i++) {
              accumulatedHeight += itemHeight(i);
            }
            targetScrollTop = accumulatedHeight;
          }

          // 根据对齐方式调整
          if (align === "center") {
            const containerHeight = containerRef.current.clientHeight;
            const itemHeightPx = typeof itemHeight === "number" ? itemHeight : itemHeight(index);
            targetScrollTop = Math.max(0, targetScrollTop - (containerHeight - itemHeightPx) / 2);
          } else if (align === "end") {
            const containerHeight = containerRef.current.clientHeight;
            const itemHeightPx = typeof itemHeight === "number" ? itemHeight : itemHeight(index);
            targetScrollTop = Math.max(0, targetScrollTop - containerHeight + itemHeightPx);
          }

          containerRef.current.scrollTop = targetScrollTop;
        },

        scrollToTop: (targetScrollTop: number) => {
          if (containerRef.current) {
            containerRef.current.scrollTop = targetScrollTop;
          }
        },

        getVisibleRange: () => ({
          start: startIndex,
          end: endIndex,
        }),
      }),
      [startIndex, endIndex, itemHeight]
    );

    // 处理滚动事件
    const handleScrollInternal = (e: React.UIEvent<HTMLDivElement>) => {
      handleScroll(e);
      onScroll?.(e.currentTarget.scrollTop);
    };

    return (
      <div
        ref={containerRef}
        className={`virtual-list ${className}`}
        style={{
          height,
          width,
          overflow: "auto",
          position: "relative",
        }}
        onScroll={handleScrollInternal}
      >
        {/* 上方占位符 */}
        <div
          ref={spacerBeforeRef}
          style={{
            height: Math.max(
              0,
              startIndex * (typeof itemHeight === "number" ? itemHeight : estimatedItemHeight)
            ),
            pointerEvents: "none",
          }}
        />

        {/* 可见项 */}
        {visibleItems.map(({ item, index }) => {
          const actualIndex = startIndex + index;
          const height = typeof itemHeight === "number" ? itemHeight : itemHeight(actualIndex);

          return (
            <div
              key={actualIndex}
              style={{
                height,
                minHeight: height,
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
              }}
            >
              {renderItem(item, actualIndex, {
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height,
              })}
            </div>
          );
        })}

        {/* 下方占位符 */}
        <div
          ref={spacerAfterRef}
          style={{
            height: Math.max(
              0,
              totalHeight -
                (endIndex + 1) * (typeof itemHeight === "number" ? itemHeight : estimatedItemHeight)
            ),
            pointerEvents: "none",
          }}
        />
      </div>
    );
  }
);

VirtualList.displayName = "VirtualList";

/**
 * 图片懒加载组件
 */
interface LazyImageProps {
  src: string;
  alt?: string;
  placeholder?: string;
  className?: string;
  width?: number | string;
  height?: number | string;
  onLoad?: () => void;
  onError?: () => void;
  threshold?: number;
  rootMargin?: string;
}

export function LazyImage({
  src,
  alt = "",
  placeholder = "",
  className = "",
  width,
  height,
  onLoad,
  onError,
  threshold = 0.1,
  rootMargin = "50px",
}: LazyImageProps) {
  const { imgRef, imageSrc, isLoading, isLoaded, error } = useLazyImage(src, {
    threshold,
    rootMargin,
    placeholder,
  });

  const handleLoad = () => {
    onLoad?.();
  };

  const handleError = () => {
    onError?.();
  };

  return (
    <div className={`lazy-image-container ${className}`} style={{ width, height }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={imageSrc}
        alt={alt}
        className={`lazy-image ${isLoading ? "loading" : ""} ${isLoaded ? "loaded" : ""} ${error ? "error" : ""}`}
        onLoad={handleLoad}
        onError={handleError}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transition: "opacity 0.3s ease",
          opacity: isLoaded ? 1 : 0,
        }}
      />

      {isLoading && (
        <div
          className="lazy-image-placeholder"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "#f5f5f5",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            className="lazy-image-spinner"
            style={{
              width: 20,
              height: 20,
              border: "2px solid #f3f3f3",
              borderTop: "2px solid #3498db",
              borderRadius: "50%",
              animation: "spin 1s linear infinite",
            }}
          ></div>
        </div>
      )}

      {error && (
        <div
          className="lazy-image-error"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "#f5f5f5",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#666",
          }}
        >
          <span>图片加载失败</span>
        </div>
      )}

      <style jsx>{`
        @keyframes spin {
          0% {
            transform: rotate(0deg);
          }
          100% {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
}

/**
 * 性能监控面板（开发环境）
 */
interface PerformancePanelProps {
  visible?: boolean;
  onClose?: () => void;
}

export function PerformancePanel({ visible = false, onClose }: PerformancePanelProps) {
  const { getAverageMetrics, clearMetrics } = usePerformanceMonitor();
  const [metrics, setMetrics] = useState<
    { name: string; count: number; avg: number; min: number; max: number }[]
  >(
    getAverageMetrics() as { name: string; count: number; avg: number; min: number; max: number }[]
  );

  if (!visible || process.env.NODE_ENV !== "development") {
    return null;
  }

  const handleRefresh = () => {
    setMetrics(getAverageMetrics());
  };

  const handleClear = () => {
    clearMetrics();
    setMetrics([]);
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 20,
        right: 20,
        width: 300,
        maxHeight: 400,
        backgroundColor: "white",
        border: "1px solid #ddd",
        borderRadius: 8,
        boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
        zIndex: 9999,
        overflow: "auto",
      }}
    >
      <div
        style={{
          padding: "12px",
          borderBottom: "1px solid #eee",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h3 style={{ margin: 0, fontSize: "14px" }}>性能监控</h3>
        <div>
          <button
            onClick={handleRefresh}
            style={{
              padding: "4px 8px",
              fontSize: "12px",
              marginRight: "4px",
              backgroundColor: "#007bff",
              color: "white",
              border: "none",
              borderRadius: "3px",
            }}
          >
            刷新
          </button>
          <button
            onClick={handleClear}
            style={{
              padding: "4px 8px",
              fontSize: "12px",
              marginRight: "4px",
              backgroundColor: "#dc3545",
              color: "white",
              border: "none",
              borderRadius: "3px",
            }}
          >
            清除
          </button>
          <button
            onClick={onClose}
            style={{
              padding: "4px 8px",
              fontSize: "12px",
              backgroundColor: "#6c757d",
              color: "white",
              border: "none",
              borderRadius: "3px",
            }}
          >
            关闭
          </button>
        </div>
      </div>

      <div style={{ padding: "12px" }}>
        {metrics.length === 0 ? (
          <div style={{ fontSize: "12px", color: "#666" }}>暂无性能数据</div>
        ) : (
          metrics.map((metric, index: number) => (
            <div
              key={index}
              style={{
                marginBottom: "8px",
                padding: "8px",
                backgroundColor: "#f8f9fa",
                borderRadius: "4px",
                fontSize: "12px",
              }}
            >
              <div style={{ fontWeight: "bold", marginBottom: "4px" }}>{metric.name}</div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>调用次数: {metric.count}</span>
                <span>平均: {metric.avg.toFixed(2)}ms</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>最小: {metric.min.toFixed(2)}ms</span>
                <span>最大: {metric.max.toFixed(2)}ms</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
