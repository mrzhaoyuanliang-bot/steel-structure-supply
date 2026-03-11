// src/components/budget/FormulaReference.tsx

import { BUDGET_PRODUCT_RULES } from "@/lib/budget/productRules";

export default function FormulaReference() {
  return (
    <section className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">
            公式与国标
          </div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-gray-900">
            产品理论重量与国标说明
          </h2>
        </div>
        <p className="max-w-2xl text-sm leading-7 text-gray-500">
          这一块完全由配置驱动，后续扩品类时只需补 `productRules`，不用重写展示组件。
        </p>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {BUDGET_PRODUCT_RULES.map((item) => (
          <article
            key={item.key}
            className="rounded-2xl border border-gray-200 bg-slate-50/70 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-gray-900">{item.name}</h3>
                <p className="mt-1 text-sm text-gray-500">{item.description}</p>
              </div>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                {item.commonUnitText}
              </span>
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="font-semibold text-gray-700">理论重量公式</dt>
                <dd className="mt-1 leading-7 text-gray-600">{item.formulaText}</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-700">对应国标号</dt>
                <dd className="mt-1 text-gray-600">{item.standardNo}</dd>
              </div>
              <div>
                <dt className="font-semibold text-gray-700">说明</dt>
                <dd className="mt-1 leading-7 text-gray-600">
                  预算页会先按该规则计算理论重量，再尝试自动带出现有销售价。
                </dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}
