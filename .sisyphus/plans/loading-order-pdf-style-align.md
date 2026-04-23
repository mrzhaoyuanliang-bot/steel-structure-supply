# 装车单 PDF 样式对齐

- 状态：已完成
- 日期：2026-04-21

## 目标

- 将装车单 PDF 调整为与合同 PDF 一致的正式分区样式。
- 保持装车单数量、件支信息、重量和来源口径不变。
- 不给装车单额外引入合同条款或签章逻辑。

## 当前结论

- 装车单 PDF 导出逻辑位于 `src/app/(site)/favorites/loading-orders/[id]/page.tsx`。
- 当前导出仍是旧版简易排版，和已经定稿的合同 PDF 风格不一致。

## 涉及文件

- `src/app/(site)/favorites/loading-orders/[id]/page.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/loading-order-pdf-style-align.md`

## 已完成

- 装车单 PDF 已套用合同 PDF 的正式抬头、信息区、表格和汇总区样式。
- 保留装车单原有字段与装车数量/重量口径，不新增合同条款或签章区。

## 下一步

- 如后续还需统一发货单、留货单 PDF，可继续复用这一套分区样式。

## 风险与禁止项

- 不改装车数量、重量、来源留货单等业务口径。
- 不改装车单创建、删除、发货跳转逻辑。
- 装车单只对齐视觉风格，不强行加入合同专属条款和盖章区。
