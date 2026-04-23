import Link from "next/link";
import {
  formatContractAmount,
  formatContractDate,
  formatContractWeight,
  getContractStatusLabel,
} from "@/lib/contract-format";
import {
  formatSettlementAmount,
  getContractPaymentStatusLabel,
  getContractPaymentStatusTone,
} from "@/lib/settlement-order-format";
import type { ContractDetail } from "@/types/contract";

function formatText(value?: string | null) {
  const text = String(value || "").trim();
  return text || "—";
}

type AdminContractDetailViewProps = {
  order: ContractDetail;
};

export default function AdminContractDetailView({ order }: AdminContractDetailViewProps) {
  return (
    <main className="min-h-screen bg-gray-50 pb-12">
      <div className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-6 md:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-gray-400">
                Admin Contract Detail
              </div>
              <h1 className="mt-2 text-3xl font-extrabold text-gray-900">合同详情</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-500">
                <span>{order.contractNo}</span>
                <span
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${getContractPaymentStatusTone(
                    order.paymentSummary.paymentStatus
                  )}`}
                >
                  {getContractPaymentStatusLabel(order.paymentSummary.paymentStatus)}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {getContractStatusLabel(order.status)}
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <Link
                href="/admin/pipeline"
                className="inline-flex h-10 items-center rounded-full border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                返回交易看板
              </Link>
              <Link
                href={`/favorites/contracts/${order.id}`}
                className="inline-flex h-10 items-center rounded-full border border-amber-200 bg-amber-50 px-4 text-sm font-semibold text-amber-800 hover:bg-amber-100"
              >
                打开前台合同页
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:px-8">
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="text-xs text-gray-500">合同总金额</div>
            <div className="mt-2 text-2xl font-bold text-gray-900">
              {formatContractAmount(order.totalAmount)}
            </div>
          </div>
          <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="text-xs text-gray-500">合同总重量</div>
            <div className="mt-2 text-2xl font-bold text-gray-900">
              {formatContractWeight(order.totalWeight)}
            </div>
          </div>
          <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="text-xs text-gray-500">累计已收</div>
            <div className="mt-2 text-2xl font-bold text-emerald-700">
              {formatSettlementAmount(order.paymentSummary.paidAmount)}
            </div>
          </div>
          <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="text-xs text-gray-500">未收金额</div>
            <div className="mt-2 text-2xl font-bold text-rose-700">
              {formatSettlementAmount(order.paymentSummary.unpaidAmount)}
            </div>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="text-lg font-bold text-gray-900">合同信息</div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs text-gray-500">客户名称</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.customerName)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">需方</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.buyerName)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">联系电话</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.contactPhone || order.customerPhone)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">联系人</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.contactPerson)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">签订日期</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatContractDate(order.signDate)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">交货地点</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.deliveryPlace)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">签订地点</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.signPlace)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">来源清单</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.listNameSnapshot)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">付款方式</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.paymentMode)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-500">价税模式</div>
                <div className="mt-1 text-sm font-semibold text-gray-900">
                  {formatText(order.priceMode)}
                </div>
              </div>
            </div>

            {order.remark ? (
              <div className="mt-4 rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <div className="text-xs text-gray-500">备注</div>
                <div className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{order.remark}</div>
              </div>
            ) : null}
          </div>

          <div className="space-y-5">
            <section className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="text-lg font-bold text-gray-900">收款概览</div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="text-xs text-gray-500">合同应收</div>
                  <div className="mt-1 text-base font-semibold text-gray-900">
                    {formatSettlementAmount(order.paymentSummary.receivableAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">已回款笔数</div>
                  <div className="mt-1 text-base font-semibold text-gray-900">
                    {order.paymentSummary.postedPaymentCount} 笔
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">已收定金/预付款</div>
                  <div className="mt-1 text-base font-semibold text-gray-900">
                    {formatSettlementAmount(order.paymentSummary.postedDepositAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">更新时间</div>
                  <div className="mt-1 text-base font-semibold text-gray-900">
                    {formatContractDate(order.updatedAt)}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="text-lg font-bold text-gray-900">履约检查</div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="text-xs text-gray-500">发货单数</div>
                  <div className="mt-1 text-base font-semibold text-gray-900">
                    {order.closeCheck?.deliveryCount ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">结算单数</div>
                  <div className="mt-1 text-base font-semibold text-gray-900">
                    {order.closeCheck?.settlementCount ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">已履约重量</div>
                  <div className="mt-1 text-base font-semibold text-gray-900">
                    {formatContractWeight(order.closeCheck?.fulfilledWeightTon)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500">尾差容差</div>
                  <div className="mt-1 text-base font-semibold text-gray-900">
                    {formatContractWeight(order.closeCheck?.toleranceWeightTon)}
                  </div>
                </div>
              </div>

              {order.closeCheck?.blockingReasons?.length ? (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <div className="text-xs font-semibold text-amber-700">当前阻塞项</div>
                  <ul className="mt-2 space-y-1 text-sm text-amber-800">
                    {order.closeCheck.blockingReasons.map((reason) => (
                      <li key={reason}>• {reason}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          </div>
        </section>

        <section className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 px-5 py-4">
            <div className="text-lg font-bold text-gray-900">合同明细</div>
            <div className="mt-1 text-sm text-gray-500">后台只读查看，不在此页执行编辑。</div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[1180px] w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs font-bold text-gray-500">
                <tr>
                  <th className="px-4 py-3">品名</th>
                  <th className="px-4 py-3">规格</th>
                  <th className="px-4 py-3">数量</th>
                  <th className="px-4 py-3">重量</th>
                  <th className="px-4 py-3">合同单价</th>
                  <th className="px-4 py-3">金额</th>
                  <th className="px-4 py-3">备注</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {order.items.map((item) => (
                  <tr key={item.id} className="align-top text-gray-700">
                    <td className="px-4 py-3 font-semibold text-gray-900">{item.productName}</td>
                    <td className="px-4 py-3">{formatText(item.specDisplay || item.spec)}</td>
                    <td className="px-4 py-3">
                      {item.quantityPiece != null
                        ? `${item.quantityPiece} 支`
                        : formatText(item.quantityText)}
                    </td>
                    <td className="px-4 py-3">{formatContractWeight(item.weight)}</td>
                    <td className="px-4 py-3">{formatContractAmount(item.contractPrice)}</td>
                    <td className="px-4 py-3">{formatContractAmount(item.amount)}</td>
                    <td className="px-4 py-3">{formatText(item.remark)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
