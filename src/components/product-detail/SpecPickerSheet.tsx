"use client";

import { useMemo } from "react";
import BottomSheet from "../common/BottomSheet";
import WheelPicker from "../common/WheelPicker";

interface SpecPickerSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}

export default function SpecPickerSheet({
  open,
  onClose,
  title = "Select Spec",
  options,
  value,
  onChange,
}: SpecPickerSheetProps) {
  // 处理选项：去重、排序、转字符串
  const processedOptions = useMemo(() => {
    const uniqueOptions = [...new Set(options.filter(Boolean))];

    // 尝试按数字排序
    const sortedOptions = uniqueOptions.sort((a, b) => {
      const aNum = parseFloat(String(a));
      const bNum = parseFloat(String(b));

      if (!isNaN(aNum) && !isNaN(bNum)) {
        return aNum - bNum; // 数字升序
      }

      // 如果不是数字，按字符串排序
      return String(a).localeCompare(String(b), "zh-CN");
    });

    return sortedOptions.map((opt) => String(opt));
  }, [options]);

  // 查找最接近当前值的选项
  const findClosestOption = (targetValue: string) => {
    const index = processedOptions.indexOf(targetValue);
    if (index >= 0) return processedOptions[index];

    // 如果当前值不在选项中，找到最接近的数字
    const targetNum = parseFloat(targetValue);
    if (!isNaN(targetNum)) {
      let closest = processedOptions[0];
      let minDiff = Math.abs(parseFloat(closest) - targetNum);

      for (const opt of processedOptions) {
        const optNum = parseFloat(opt);
        if (!isNaN(optNum)) {
          const diff = Math.abs(optNum - targetNum);
          if (diff < minDiff) {
            minDiff = diff;
            closest = opt;
          }
        }
      }

      return closest;
    }

    return processedOptions[0] || "";
  };

  // 处理完成按钮
  const handleComplete = () => {
    const finalValue = value || processedOptions[0] || "";
    onChange(finalValue);
    onClose();
  };

  // 处理取消按钮
  const handleCancel = () => {
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleCancel}
      title={title}
      showHeader={true}
      showCloseButton={false} // 我们使用自定义按钮
    >
      <div className="px-4 py-6">
        {/* 滚轮选择器 */}
        <div className="max-h-[50vh] flex items-center justify-center">
          <WheelPicker
            items={processedOptions}
            value={findClosestOption(value)}
            onChange={onChange}
            itemHeight={44}
            visibleItemCount={7}
          />
        </div>

        {/* 底部按钮 */}
        <div className="flex gap-3 mt-6">
          <button
            type="button"
            onClick={handleCancel}
            className="flex-1 h-12 rounded-2xl border border-gray-200 bg-white text-gray-700 font-bold text-sm hover:border-blue-200 hover:text-blue-700 transition active:scale-[0.99]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleComplete}
            className="flex-1 h-12 rounded-2xl bg-blue-600 text-white font-bold text-sm active:scale-[0.99] transition"
          >
            Done
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
