// 性能优化工具和 Hook
"use client";

import { useCallback, useRef, useEffect, useState, useMemo } from "react";

/**
 * 原生防抖函数
 */
function debounce<T extends (...args: unknown[]) => unknown>(fn: T, delay: number): T {
  let timeoutId: NodeJS.Timeout;

  return ((...args: unknown[]) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  }) as T;
}

/**
 * 原生节流函数
 */
function throttle<T extends (...args: unknown[]) => unknown>(fn: T, delay: number): T {
  let lastCallTime = 0;

  return ((...args: unknown[]) => {
    const now = Date.now();
    if (now - lastCallTime >= delay) {
      lastCallTime = now;
      fn(...args);
    }
  }) as T;
}

/**
 * 性能监控配置
 */
interface PerformanceConfig {
  enableMetrics?: boolean;
  sampleRate?: number;
  maxEntries?: number;
}

/**
 * 性能指标接口
 */
interface PerformanceMetric {
  name: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  type: "render" | "api" | "user_interaction" | "resource_load";
  metadata?: Record<string, unknown>;
}

/**
 * 性能监控 Hook
 */
export function usePerformanceMonitor(config: PerformanceConfig = {}) {
  const metricsRef = useRef<PerformanceMetric[]>([]);
  const isMonitoring = false;

  const {
    enableMetrics = process.env.NODE_ENV === "development",
    sampleRate = 1.0,
    maxEntries = 100,
  } = config;

  const startMetric = useCallback(
    (name: string, type: PerformanceMetric["type"], metadata?: Record<string, unknown>) => {
      if (!enableMetrics || Math.random() > sampleRate) return null;

      const metric: PerformanceMetric = {
        name,
        startTime: performance.now(),
        type,
        metadata,
      };

      return metric;
    },
    [enableMetrics, sampleRate]
  );

  const endMetric = useCallback(
    (metric: PerformanceMetric | null) => {
      if (!metric) return;

      metric.endTime = performance.now();
      metric.duration = metric.endTime - metric.startTime;

      metricsRef.current.push(metric);

      // 限制条目数量
      if (metricsRef.current.length > maxEntries) {
        metricsRef.current = metricsRef.current.slice(-maxEntries);
      }

      // 开发环境输出性能信息
      if (enableMetrics) {
        console.log(`[Performance] ${metric.name}: ${metric.duration.toFixed(2)}ms`, metric);
      }
    },
    [enableMetrics, maxEntries]
  );

  const getMetrics = useCallback(() => {
    return [...metricsRef.current];
  }, []);

  const clearMetrics = useCallback(() => {
    metricsRef.current = [];
  }, []);

  const getAverageMetrics = useCallback(() => {
    const metrics = metricsRef.current;
    const grouped = metrics.reduce(
      (acc, metric) => {
        if (!acc[metric.name]) {
          acc[metric.name] = [];
        }
        acc[metric.name].push(metric);
        return acc;
      },
      {} as Record<string, PerformanceMetric[]>
    );

    const averages = Object.entries(grouped).map(([name, metricList]) => {
      const durations = metricList.filter((m) => m.duration !== undefined).map((m) => m.duration!);
      const avg =
        durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
      const min = Math.min(...durations);
      const max = Math.max(...durations);

      return { name, count: metricList.length, avg, min, max };
    });

    return averages;
  }, []);

  return {
    isMonitoring,
    startMetric,
    endMetric,
    getMetrics,
    clearMetrics,
    getAverageMetrics,
  };
}

/**
 * 图片懒加载 Hook
 */
export function useLazyImage(
  src?: string,
  options?: {
    threshold?: number;
    rootMargin?: string;
    placeholder?: string;
  }
) {
  const [imageSrc, setImageSrc] = useState<string>(options?.placeholder || "");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const { threshold = 0.1, rootMargin = "50px" } = options || {};

  useEffect(() => {
    if (!src) return;

    const img = imgRef.current;
    if (!img) return;

    // 如果浏览器原生支持懒加载，直接使用
    if ("loading" in HTMLImageElement.prototype) {
      img.loading = "lazy";
      setImageSrc(src);
      return;
    }

    // 使用 Intersection Observer 实现懒加载
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsLoading(true);
            setImageSrc(src);
            observerRef.current?.unobserve(img);
          }
        });
      },
      { threshold, rootMargin }
    );

    observerRef.current.observe(img);

    return () => {
      observerRef.current?.unobserve(img);
    };
  }, [src, threshold, rootMargin]);

  const handleLoad = useCallback(() => {
    setIsLoading(false);
    setIsLoaded(true);
    setError(null);
  }, []);

  const handleError = useCallback(() => {
    setIsLoading(false);
    setIsLoaded(false);
    setError("图片加载失败");
  }, []);

  return {
    imgRef,
    imageSrc,
    isLoading,
    isLoaded,
    error,
    handleLoad,
    handleError,
  };
}

/**
 * 虚拟滚动 Hook
 */
export function useVirtualScroll<T>(
  items: T[],
  itemHeight: number | ((index: number) => number),
  containerHeight: number,
  overscan: number = 5
) {
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const getItemHeight = useCallback(
    (index: number) => {
      return typeof itemHeight === "function" ? itemHeight(index) : itemHeight;
    },
    [itemHeight]
  );

  const { startIndex, endIndex, visibleItems, totalHeight } = useMemo(() => {
    if (items.length === 0) {
      return {
        startIndex: 0,
        endIndex: 0,
        visibleItems: [],
        totalHeight: 0,
      };
    }

    // 计算总高度
    let totalHeight = 0;
    const heights: number[] = [];

    for (let i = 0; i < items.length; i++) {
      const height = getItemHeight(i);
      heights.push(height);
      totalHeight += height;
    }

    // 找到第一个可见项
    let startIndex = 0;
    let offsetY = 0;

    for (let i = 0; i < items.length; i++) {
      if (offsetY + heights[i] > scrollTop) {
        startIndex = i;
        break;
      }
      offsetY += heights[i];
    }

    // 找到最后一个可见项
    let endIndex = startIndex;
    let currentHeight = offsetY;

    for (let i = startIndex; i < items.length; i++) {
      if (currentHeight > scrollTop + containerHeight) {
        break;
      }
      currentHeight += heights[i];
      endIndex = i;
    }

    // 应用 overscan
    startIndex = Math.max(0, startIndex - overscan);
    endIndex = Math.min(items.length - 1, endIndex + overscan);

    // 获取可见项
    const visibleItems = items.slice(startIndex, endIndex + 1).map((item, index) => ({
      item,
      index: startIndex + index,
    }));

    return {
      startIndex,
      endIndex,
      visibleItems,
      totalHeight,
    };
  }, [items, getItemHeight, scrollTop, containerHeight, overscan]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  return {
    containerRef,
    visibleItems,
    totalHeight,
    startIndex,
    endIndex,
    handleScroll,
    scrollTop,
  };
}

/**
 * API 缓存 Hook
 */
export function useApiCache() {
  const cacheRef = useRef<Map<string, { data: unknown; timestamp: number; ttl: number }>>(
    new Map()
  );

  const setCache = useCallback((key: string, data: unknown, ttl: number = 300000) => {
    // 默认5分钟
    cacheRef.current.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
    });
  }, []);

  const getCache = useCallback((key: string): unknown | null => {
    const cached = cacheRef.current.get(key);
    if (!cached) return null;

    const now = Date.now();
    if (now - cached.timestamp > cached.ttl) {
      cacheRef.current.delete(key);
      return null;
    }

    return cached.data;
  }, []);

  const clearCache = useCallback((pattern?: RegExp) => {
    if (pattern) {
      const keys = Array.from(cacheRef.current.keys()).filter((key) => pattern.test(key));
      keys.forEach((key) => cacheRef.current.delete(key));
    } else {
      cacheRef.current.clear();
    }
  }, []);

  const getCacheStats = useCallback(() => {
    const cache = cacheRef.current;
    const now = Date.now();
    let validCount = 0;
    let expiredCount = 0;

    cache.forEach((cached) => {
      if (now - cached.timestamp > cached.ttl) {
        expiredCount++;
      } else {
        validCount++;
      }
    });

    return {
      total: cache.size,
      valid: validCount,
      expired: expiredCount,
      memoryUsage: JSON.stringify(Array.from(cache.entries())).length,
    };
  }, []);

  // 定期清理过期缓存
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      cacheRef.current.forEach((cached, key) => {
        if (now - cached.timestamp > cached.ttl) {
          cacheRef.current.delete(key);
        }
      });
    }, 60000); // 每分钟清理一次

    return () => clearInterval(interval);
  }, []);

  return {
    setCache,
    getCache,
    clearCache,
    getCacheStats,
  };
}

/**
 * 防抖 Hook
 */
export function useDebounce<T extends (...args: unknown[]) => unknown>(
  fn: T,
  delay: number,
  deps: React.DependencyList = []
): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => debounce(fn, delay), [fn, delay, ...deps]) as T;
}

/**
 * 节流 Hook
 */
export function useThrottle<T extends (...args: unknown[]) => unknown>(
  fn: T,
  delay: number,
  deps: React.DependencyList = []
): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => throttle(fn, delay), [fn, delay, ...deps]) as T;
}

/**
 * 资源预加载 Hook
 */
export function useResourcePreloader() {
  const preloadImage = useCallback((src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }, []);

  const preloadScript = useCallback((src: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.onload = () => {
        document.head.removeChild(script);
        resolve();
      };
      script.onerror = () => {
        document.head.removeChild(script);
        reject();
      };
      script.src = src;
      document.head.appendChild(script);
    });
  }, []);

  const preloadStyle = useCallback((href: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "style";
      link.onload = () => {
        document.head.removeChild(link);
        resolve();
      };
      link.onerror = () => {
        document.head.removeChild(link);
        reject();
      };
      link.href = href;
      document.head.appendChild(link);
    });
  }, []);

  const batchPreload = useCallback(
    async (resources: Array<{ type: "image" | "script" | "style"; src: string }>) => {
      const promises = resources.map((resource) => {
        switch (resource.type) {
          case "image":
            return preloadImage(resource.src);
          case "script":
            return preloadScript(resource.src);
          case "style":
            return preloadStyle(resource.src);
          default:
            return Promise.resolve();
        }
      });

      try {
        await Promise.allSettled(promises);
      } catch (error) {
        console.warn("资源预加载部分失败:", error);
      }
    },
    [preloadImage, preloadScript, preloadStyle]
  );

  return {
    preloadImage,
    preloadScript,
    preloadStyle,
    batchPreload,
  };
}

/**
 * 内存使用监控 Hook
 */
export function useMemoryMonitor() {
  const [memoryInfo, setMemoryInfo] = useState<{
    used: number;
    total: number;
    percentage: number;
  } | null>(null);

  const updateMemoryInfo = useCallback(() => {
    if ("memory" in performance) {
      const memory = (performance as PerformanceWithMemory).memory;
      const used = memory.usedJSHeapSize / 1024 / 1024; // MB
      const total = memory.totalJSHeapSize / 1024 / 1024; // MB
      const percentage = (used / total) * 100;

      setMemoryInfo({ used, total, percentage });

      // 内存使用警告
      if (percentage > 80) {
        console.warn(
          `内存使用率过高: ${percentage.toFixed(1)}% (${used.toFixed(1)}MB / ${total.toFixed(1)}MB)`
        );
      }
    }
  }, []);

  useEffect(() => {
    // 每5秒更新一次内存信息
    const interval = setInterval(updateMemoryInfo, 5000);
    updateMemoryInfo(); // 立即更新一次

    return () => clearInterval(interval);
  }, [updateMemoryInfo]);

  return memoryInfo;
}

type PerformanceWithMemory = Performance & {
  memory: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
  };
};
