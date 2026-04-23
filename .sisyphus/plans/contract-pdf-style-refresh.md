# 合同 PDF 样式优化

- 状态：已完成
- 日期：2026-04-21

## 目标

- 将合同节点 PDF 调整为更接近正式合同的直角分区版式。
- 补齐合同 PDF 明细表“数量”列的数据展示，兼容旧合同数量字段。
- 保持现有合同字段、价格逻辑和数据库结构不变。

## 当前结论

- 合同 PDF 导出逻辑集中在 `src/components/favorites/ContractEditor.tsx`。
- 现有 PDF 样式仍是旧版直绘结构，数量列仅依赖 `quantityText`，缺少稳定兜底。
- 数据层已存在 `quantityPiece`，可用于旧合同或异常数据兼容，无需改表。

## 涉及文件

- `src/components/favorites/ContractEditor.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/contract-pdf-style-refresh.md`

## 已完成

- 合同 PDF 已去掉圆角卡片，改为正式单据的直线分区样式，明细表宽度已与其他内容区对齐。
- PDF 明细“数量”列已按品类规则生成：米重类品种（不含 `c/z` 型钢）显示 `卷`，管类和型钢类显示 `支`。
- 编辑器内恢复保留旧合同的 `quantityPiece`，避免打开后再保存时丢失原有支数信息。

## 下一步

- 若后续还要统一其他单据 PDF 样式，可沿用同一套卡片布局和表格配色。
- 仓库当前仍有采购/装车模块的历史 TypeScript 报错，后续需单独清理。

## 风险与禁止项

- 不改收藏键、不改合同价格税务逻辑、不改 Prisma 字段。
- 只做合同 PDF 导出和数量兼容，不扩散到其他单据样式。
- 旧合同数量兼容仅做展示与原值保留，不擅自改历史数据。
