# 进货单合同列表联动

- 状态：已完成
- 日期：2026-04-19

## 目标

- 让进货单详情页支持查看并切换同合同下的其他进货单。

## 当前结论

- 进货单详情页已提供“本合同进货单”列表。
- 同合同单据可以直接在详情页内切换，不必回列表页。

## 涉及文件

- `src/lib/purchase-orders.ts`
- `src/app/api/purchase-orders/route.ts`
- `src/app/api/admin/purchase-orders/route.ts`
- `src/app/(site)/favorites/purchase-orders/[id]/page.tsx`

## 已完成

- 新增按用户加合同查询进货单列表能力。
- 前后台列表接口共用同一查询能力。
- 详情页加入当前页高亮的同合同导航列表。

## 下一步

- 无；后续类似详情页联动可复用同一模式。

## 风险与禁止项

- 只补导航能力，不改进货单业务口径。
