# 装车单计划装车数量 / 过磅重量重构

- 状态：`待开始`
- 日期：`2026-04-22`

## 目标

- 将装车单详情页、编辑页、PDF 的“计划装车数量”和“过磅重量”彻底拆开显示。
- 保持现有业务文案风格不变，只调整字段语义与列标，不影响合同、留货、发货、进货链路。
- 复制内容继续只输出“计划装车数量”，不追加“过磅重量”。

## 当前结论

- 当前装车链路已经有两套字段基础：`quantityTon / quantityCase / quantityPiece` 表示计划装车口径，`lineWeightTon` 表示实际重量。
- 装车详情页、PDF、复制文案目前仍把这两套口径混在“装车数量 / 重量”里展示，导致业务理解不稳定。
- `src/lib/loading-orders.ts` 的更新逻辑会在编辑装车单时同时维护计划数量与 `lineWeightTon`，这说明重构可以优先从展示层和文案层切入，再决定是否补类型命名。
- 复制文案当前通过 `buildLoadingOrderCopyText` 同时输出数量和重量，本次需要改成只保留计划装车数量。

## 涉及文件

- `src/types/loading-order.ts`
- `src/lib/loading-order-format.ts`
- `src/lib/loading-orders.ts`
- `src/app/(site)/favorites/loading-orders/[id]/page.tsx`
- `src/components/favorites/LoadingOrderEditor.tsx`

## 已完成

- 梳理了装车单详情页、编辑页、PDF、复制文案、后端更新逻辑的入口和当前字段语义。
- 确认本次不能直接把字段乱改名，必须先保证 `quantityTon` 仍承担计划装车数量，`lineWeightTon` 仍承担实际过磅重量，避免影响发货和结算继承。

## 下一步

- 先出字段与页面映射表，明确每个区域显示“计划装车数量”还是“过磅重量”。
- 再改装车详情页与编辑页 UI，最后调整 PDF 和复制文案。
- 改动后重点回归：合同 -> 留货 -> 库存 -> 装车 -> 发货 -> 结算。

## 风险与禁止项

- 不要直接改坏 `src/lib/loading-orders.ts` 里现有库存扣减、撤销装车、发货映射逻辑。
- 不要让发货单、结算单失去对装车实际重量的继承能力。
- 不要在未确认迁移方案前随意重命名数据库字段或 API 字段。
- 不要修改合同、留货、库存页面既有业务口径，只处理装车单自己的展示与编辑语义。
