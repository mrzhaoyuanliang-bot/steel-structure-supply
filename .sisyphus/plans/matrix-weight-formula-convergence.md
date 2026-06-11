# 矩阵重量公式收口

- 状态：已完成
- 日期：2026-06-11
- 负责人：Codex

## 目标

- 将基础矩阵生成模块里的板带/卷类米重计算收口到统一公式模块。
- 保持 `generateSpecs` 返回结构不变，避免影响现有调用方。

## 当前结论

- `src/lib/matrix/*` 模块只需要保留字段组装，实际公式调用 `src/lib/steelWeightFormula.ts`。
- 调用方消费的是 `weight` 字段，字段名和数值精度保持不变即可无感接入。

## 涉及文件

- `src/lib/matrix/strip_hot.ts`
- `src/lib/matrix/strip_galvanized.ts`
- `src/lib/matrix/coil_galvanized.ts`
- `src/lib/matrix/coil_color.ts`

## 已完成

- `strip_hot`、`strip_galvanized`、`coil_galvanized`、`coil_color` 矩阵模块的米重计算已改为调用 `calcStripKgPerMeter`。
- `generateSpecs` 返回结构保持不变，仍通过 `weight` 字段向调用方传递米重。
- 全库计算代码中的直接重量系数已收口；剩余系数只存在于公式说明文案。

## 下一步

- 手工抽查基础价矩阵生成，确认 `weight` 字段仍按原精度展示。

## 风险与禁止项

- 不修改价格计算公式。
- 不修改 `generateSpecs` 返回字段结构。
- 不修改数据库字段和 Prisma 模型。
