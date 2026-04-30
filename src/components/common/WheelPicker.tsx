"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// 音效开关常量
const ENABLE_PICKER_TICK = true;

// WebAudio 滚轮轻触音效管理
class PickerAudioManager {
  private audioContext: AudioContext | null = null;
  private lastPlayTime = 0;
  private minInterval = 42; // 最小播放间隔，贴近滚轮快速拨动节奏

  constructor() {
    this.initAudioContext();
  }

  private initAudioContext() {
    if (typeof window === "undefined") return;
    try {
      const audioCtor = window.AudioContext || (window as WebkitWindow).webkitAudioContext || null;
      if (!audioCtor) return;
      this.audioContext = new audioCtor();
    } catch (e) {
      console.warn("WebAudio not supported:", e);
    }
  }

  // 用户手势解锁 AudioContext（iOS 必需）
  unlock() {
    if (this.audioContext?.state === "suspended") {
      this.audioContext.resume().catch(() => {
        // 静默忽略
      });
    }
  }

  // 播放接近 iOS 滚轮的轻短 tick 音效
  playTick() {
    if (!ENABLE_PICKER_TICK || !this.audioContext) return;

    const now = Date.now();
    if (now - this.lastPlayTime < this.minInterval) return;
    this.lastPlayTime = now;

    try {
      const ctx = this.audioContext;
      const nowTime = ctx.currentTime;
      const tickOsc = ctx.createOscillator();
      const tickGain = ctx.createGain();
      const noiseSource = ctx.createBufferSource();
      const noiseFilter = ctx.createBiquadFilter();
      const noiseGain = ctx.createGain();
      const masterGain = ctx.createGain();

      const noiseBuffer = ctx.createBuffer(
        1,
        Math.max(1, Math.floor(ctx.sampleRate * 0.018)),
        ctx.sampleRate
      );
      const noiseData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseData.length; i += 1) {
        noiseData[i] = (Math.random() * 2 - 1) * (1 - i / noiseData.length);
      }

      tickOsc.connect(tickGain);
      tickGain.connect(masterGain);
      noiseSource.buffer = noiseBuffer;
      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(masterGain);
      masterGain.connect(ctx.destination);

      tickOsc.type = "sine";
      tickOsc.frequency.setValueAtTime(1180, nowTime);
      tickOsc.frequency.exponentialRampToValueAtTime(760, nowTime + 0.026);

      tickGain.gain.setValueAtTime(0, nowTime);
      tickGain.gain.linearRampToValueAtTime(0.018, nowTime + 0.004);
      tickGain.gain.exponentialRampToValueAtTime(0.0001, nowTime + 0.04);

      noiseFilter.type = "bandpass";
      noiseFilter.frequency.setValueAtTime(2600, nowTime);
      noiseFilter.Q.value = 1.8;

      noiseGain.gain.setValueAtTime(0, nowTime);
      noiseGain.gain.linearRampToValueAtTime(0.012, nowTime + 0.003);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, nowTime + 0.024);

      masterGain.gain.setValueAtTime(0.58, nowTime);

      tickOsc.start(nowTime);
      noiseSource.start(nowTime);
      tickOsc.stop(nowTime + 0.045);
      noiseSource.stop(nowTime + 0.028);

      // 震动反馈（Android）
      if (navigator.vibrate) {
        try {
          navigator.vibrate(8);
        } catch {
          // 忽略震动错误
        }
      }
    } catch {
      // 静默失败，不影响功能
    }
  }
}

// 全局音频管理器实例
const audioManager = new PickerAudioManager();

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

interface WheelPickerProps {
  items: string[];
  value: string;
  onChange: (value: string) => void;
  onItemClick?: (value: string) => void;
  itemHeight?: number;
  visibleItemCount?: number;
}

export default function WheelPicker({
  items,
  value,
  onChange,
  onItemClick,
  itemHeight = 44,
  visibleItemCount = 7,
}: WheelPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isInitialized, setIsInitialized] = useState(false);

  // 解锁音频（在用户交互时）
  useEffect(() => {
    const handleUserInteraction = () => {
      audioManager.unlock();
      document.removeEventListener("touchstart", handleUserInteraction);
      document.removeEventListener("mousedown", handleUserInteraction);
    };

    document.addEventListener("touchstart", handleUserInteraction, { once: true });
    document.addEventListener("mousedown", handleUserInteraction, { once: true });

    return () => {
      document.removeEventListener("touchstart", handleUserInteraction);
      document.removeEventListener("mousedown", handleUserInteraction);
    };
  }, []);

  // 查找当前值的索引
  const findItemIndex = useCallback(
    (targetValue: string) => {
      const index = items.indexOf(targetValue);
      return index >= 0 ? index : 0;
    },
    [items]
  );

  // 初始化选中项
  useEffect(() => {
    if (!isInitialized && items.length > 0) {
      const index = findItemIndex(value);
      setSelectedIndex(index);
      setIsInitialized(true);
    }
  }, [items, value, isInitialized, findItemIndex]);

  // 滚动到指定项
  const scrollToItem = useCallback(
    (index: number) => {
      if (!scrollerRef.current) return;

      const clampedIndex = Math.max(0, Math.min(index, items.length - 1));
      const scrollTop = clampedIndex * itemHeight;

      scrollerRef.current.scrollTo({
        top: scrollTop,
        behavior: "smooth",
      });

      setSelectedIndex(clampedIndex);
    },
    [itemHeight, items.length]
  );

  // 处理滚动结束
  const handleScrollEnd = useCallback(() => {
    if (!scrollerRef.current) return;

    const scrollTop = scrollerRef.current.scrollTop;
    const index = Math.round(scrollTop / itemHeight);
    const clampedIndex = Math.max(0, Math.min(index, items.length - 1));

    // 吸附到最近项
    scrollToItem(clampedIndex);

    // 触发变化回调
    const newValue = items[clampedIndex];
    if (newValue !== value) {
      onChange(newValue);

      // 播放音效（只有当值真正改变时）
      if (ENABLE_PICKER_TICK) {
        audioManager.playTick();
      }
    }
  }, [itemHeight, items, onChange, scrollToItem, value]);

  // 滚动事件处理（带节流）
  useEffect(() => {
    let scrollTimeout: NodeJS.Timeout;
    let lastScrollTime = 0;

    const handleScroll = () => {
      const now = Date.now();
      lastScrollTime = now;

      // 清除之前的超时
      if (scrollTimeout) clearTimeout(scrollTimeout);

      // 设置新的超时，滚动停止 150ms 后处理
      scrollTimeout = setTimeout(() => {
        // 确保是真正的滚动停止
        if (now === lastScrollTime) {
          handleScrollEnd();
        }
      }, 150);
    };

    const scroller = scrollerRef.current;
    if (scroller) {
      scroller.addEventListener("scroll", handleScroll, { passive: true });

      return () => {
        scroller.removeEventListener("scroll", handleScroll);
        if (scrollTimeout) clearTimeout(scrollTimeout);
      };
    }
  }, [items, value, onChange, itemHeight, handleScrollEnd]);

  // 计算 padding 使选中项居中
  const paddingTop = ((visibleItemCount - 1) / 2) * itemHeight;

  return (
    <div ref={containerRef} className="relative">
      {/* 中央高亮区域 */}
      <div
        className="absolute left-0 right-0 bg-blue-50/30 border-y border-blue-200/50 pointer-events-none z-10"
        style={{
          height: `${itemHeight}px`,
          top: `${paddingTop}px`,
        }}
      />

      {/* 上下渐隐遮罩 */}
      <div
        className="absolute left-0 right-0 bg-gradient-to-b from-white via-transparent to-transparent pointer-events-none z-20"
        style={{
          height: `${paddingTop}px`,
          top: 0,
        }}
      />
      <div
        className="absolute left-0 right-0 bg-gradient-to-t from-white via-transparent to-transparent pointer-events-none z-20"
        style={{
          height: `${paddingTop}px`,
          bottom: 0,
        }}
      />

      {/* 滚动容器 */}
      <div
        ref={scrollerRef}
        className="relative overflow-y-auto scroll-smooth"
        style={{
          height: `${visibleItemCount * itemHeight}px`,
          paddingTop: `${paddingTop}px`,
          paddingBottom: `${paddingTop}px`,
          WebkitOverflowScrolling: "touch", // iOS 惯性滚动
          scrollSnapType: "y mandatory", // 吸附支持
        }}
      >
        {items.map((item, index) => (
          <div
            key={`${item}-${index}`}
            className="flex items-center justify-center text-gray-800 cursor-pointer transition-all duration-200 hover:bg-blue-100/50"
            style={{
              height: `${itemHeight}px`,
              scrollSnapAlign: "center",
              fontSize: selectedIndex === index ? "18px" : "16px",
              fontWeight: selectedIndex === index ? 600 : 400,
              color: selectedIndex === index ? "#1e40af" : "#374151",
            }}
            onClick={() => {
              scrollToItem(index);
              if (item !== value) {
                onChange(item);
                if (ENABLE_PICKER_TICK) {
                  audioManager.playTick();
                }
              }
              onItemClick?.(item);
            }}
          >
            {item}
          </div>
        ))}
      </div>

      {/* 上下方向按钮（可访问性） */}
      <div className="absolute left-0 right-0 top-0 flex justify-between p-2 pointer-events-none z-30">
        <button
          type="button"
          className="w-8 h-8 bg-white/80 rounded-full shadow-md flex items-center justify-center pointer-events-auto active:scale-95 transition"
          onClick={() => {
            const newIndex = Math.max(0, selectedIndex - 1);
            scrollToItem(newIndex);
            if (items[newIndex] !== value) {
              onChange(items[newIndex]);
              if (ENABLE_PICKER_TICK) {
                audioManager.playTick();
              }
            }
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path
              d="M8 12L4 8L8 4"
              stroke="#374151"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          className="w-8 h-8 bg-white/80 rounded-full shadow-md flex items-center justify-center pointer-events-auto active:scale-95 transition"
          onClick={() => {
            const newIndex = Math.min(items.length - 1, selectedIndex + 1);
            scrollToItem(newIndex);
            if (items[newIndex] !== value) {
              onChange(items[newIndex]);
              if (ENABLE_PICKER_TICK) {
                audioManager.playTick();
              }
            }
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path
              d="M8 4L12 8L8 12"
              stroke="#374151"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
