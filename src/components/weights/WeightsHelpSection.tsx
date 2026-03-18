type Props = {
  mode: "base" | "pipe" | "profile";
};

export default function WeightsHelpSection({ mode }: Props) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <h2 className="text-xl font-bold text-gray-900 mb-4">常用计算公式</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h3 className="text-lg font-bold text-gray-900 mb-3">
            {mode === "profile" ? "查表与常见口径" : "常见业务口径"}
          </h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="font-medium">带钢/卷板</span>
              <span className="font-mono text-gray-600">宽度×厚度×7.85÷1000</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="font-medium">方/矩管</span>
              <span className="font-mono text-gray-600">0.0157×(A+B-2t)×t</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="font-medium">圆管</span>
              <span className="font-mono text-gray-600">0.02466×(D-t)×t</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="font-medium">C/Z 型钢</span>
              <span className="font-mono text-gray-600">展开宽×厚度×7.85÷1000</span>
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-lg font-bold text-gray-900 mb-3">型钢说明</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="font-medium">角钢</span>
              <span className="font-mono text-gray-600">优先查理论重量表</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="font-medium">槽钢</span>
              <span className="font-mono text-gray-600">优先查理论重量表</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="font-medium">工字钢</span>
              <span className="font-mono text-gray-600">优先查理论重量表</span>
            </div>
            <div className="flex justify-between py-2 border-b border-gray-100">
              <span className="font-medium">H 型钢</span>
              <span className="font-mono text-gray-600">缺表时显示待补充</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 p-4 bg-amber-50 rounded-lg border border-amber-100">
        <h4 className="font-bold text-amber-900 mb-2">计算说明</h4>
        <ul className="text-sm text-amber-800 space-y-1">
          <li>• 密度统一采用 7.85g/cm³（碳钢常用理论密度）。</li>
          <li>• 基础价格类重点看米重和一吨出多少米，适合带钢、卷板、C/Z 型钢业务测算。</li>
          <li>• 管类重点看支重和一吨出多少支，默认按常用定尺长度换算。</li>
          <li>• 型钢类以理论重量表查询为主，不强行统一成公式输入页。</li>
          <li>• 页面结果用于销售报价、采购沟通和快速选型，实际交付以合同与实物为准。</li>
        </ul>
      </div>
    </div>
  );
}
