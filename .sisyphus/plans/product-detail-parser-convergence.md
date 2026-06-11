# 产品详情页规格解析收敛

- 状态：已完成
- 日期：2026-06-11
- 负责人：Codex

## 目标

- 收敛产品详情页本地规格解析副本，避免前后端解析口径分叉。
- 让详情页价格查询回填复用统一规格解析规则。
- 保持价格公式、收藏 key 和税价逻辑不变。

## 当前结论

- `WT`、`AB_C`、`MAX_MIN`、`MODEL_THICKNESS` 已改为复用 `src/lib/pricing/unifiedSnapshot.ts` 的统一解析函数。
- `ABC_T` 当前统一模块没有独立导出函数，详情页暂保留本地轻量适配。
- 本次只影响详情页初始规格回填/查询参数构造，不修改报价计算和收藏逻辑。
- 角钢、槽钢等 `STEEL_HASH_RANGE` 行的支重只应显示在理论重量列，不参与规格列拼接。

## 涉及文件

- `src/app/(site)/products/[slug]/ProductClientView.tsx`
- `src/components/product-detail/PriceQuerySection.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/product-detail-parser-convergence.md`

## 已完成

- 移除详情页 `WT`、`AB_C`、`MAX_MIN`、`MODEL_THICKNESS` 四类本地解析规则。
- 详情页按 `parseStrategy` 调用统一解析函数，保证 `0.3*1000` 与 `1000*0.3` 等输入口径一致。
- 保留 `ABC_T` 本地适配，避免扩大统一模块改动范围。
- 修复 `STEEL_HASH_RANGE` 规格列误把 `weightText` 当厚度拼接的问题，规格列恢复只显示 `5#23-24` 这类型号范围。

## 下一步

- 手工打开产品详情页，抽查板卷、方矩管、圆管、C/Z 型钢的默认规格回填。
- 如后续要完全去掉本地解析副本，可在统一模块新增并导出 `ABC_T` 专用解析函数。

## 风险与禁止项

- 不碰收藏 key 生成和收藏状态判断。
- 不改价格公式、税价逻辑、理论重量公式。
- 不做无关重构；`ABC_T` 收敛留到独立小改动处理。
