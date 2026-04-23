# 付款节点付款单列表

- 状态：已完成
- 日期：2026-04-20

## 目标

- 让采购链 `付款` 节点详情页支持查看并切换同一应付款下的全部付款单。

## 当前结论

- 付款单详情页已提供“本应付款付款单”列表。
- 用户可以在同一应付款口径下直接切换不同付款单。

## 涉及文件

- `src/lib/purchase-payment-records.ts`
- `src/app/api/purchase-payment-records/route.ts`
- `src/app/(site)/favorites/purchase-payment-records/[id]/page.tsx`

## 已完成

- 新增按用户查询付款单列表能力，支持按 `purchaseOrderId` / `contractId` 过滤。
- 列表接口已接入详情页导航区。

## 下一步

- 无；若继续补其他节点详情列表，复用同一查询模式。

## 风险与禁止项

- 只补详情页导航，不改付款单业务数据。
