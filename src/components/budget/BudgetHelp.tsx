// src/components/budget/BudgetHelp.tsx

const items = [
  {
    title: "如何选产品与规格",
    body: "先选产品类型，再填写型号或关键尺寸。不同产品会自动切换字段，方管/圆管默认带出常用长度，H型钢/角钢/槽钢按型号查理论米重。",
  },
  {
    title: "如何自动带出价格",
    body: "页面优先复用现有公开报价快照接口抓吨价，再按当前计价单位自动换算成米价或支价。命不中时会提示“暂无报价”，可直接手动覆盖单价。",
  },
  {
    title: "如何看汇总结果",
    body: "每行会实时计算理论重量与金额，底部汇总显示总行数、总重量、含税总价和不含税总价，适合做采购对比、加工下料和工程预算。",
  },
];

export default function BudgetHelp() {
  return (
    <section className="rounded-[28px] border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="max-w-3xl">
        <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">
          使用说明
        </div>
        <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-gray-900">
          预算页不是公式展示，而是可直接落预算的工具
        </h2>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.title} className="rounded-2xl border border-gray-200 bg-slate-50/70 p-4">
            <h3 className="text-base font-extrabold text-gray-900">{item.title}</h3>
            <p className="mt-2 text-sm leading-7 text-gray-600">{item.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        提示：自动带出的价格仅作预算参考，实际成交价以当日报价、锁价结果及税费口径为准。
      </div>
    </section>
  );
}
