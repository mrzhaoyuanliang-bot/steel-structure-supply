# WT 规格解析口径统一

- 状态：`已完成`
- 日期：`2026-06-11`
- 负责人：`Codex`

## 目标

- 统一带钢/板卷 WT 规格解析，支持 `宽*厚` 和 `厚*宽` 两种输入。
- 修复智能查价和报价接口对 `spec=宽度、thickness=厚度` 的匹配。
- 不改变价格、税率、收藏 key 和数据库结构。

## 当前结论

- WT 规格应统一按“大数为宽、小数为厚”解析。
- 基础类报价行当前主口径是 `spec=宽度`，厚度在独立 `thickness` 字段。

## 涉及文件

- `src/lib/pricing/unifiedSnapshot.ts`
- `src/app/api/public/price-search/route.ts`
- `src/app/api/public/quotes/route.ts`

## 已完成

- `parseSpecWT` 改为统一按“大数=宽、小数=厚”解析，`1000*0.3` 与 `0.3*1000` 输出一致。
- `/api/public/price-search` 的 WT 拆分改为复用 `parseSpecWT`，避免厚宽反写查不到。
- `/api/public/quotes` 基础类匹配优先读取 `row.spec + row.thickness`，兼容当前 `spec=宽度、thickness=厚度` 的报价行。

## 下一步

- 手工验证智能查价和报价接口对 `1000*0.3`、`0.3*1000` 返回一致。

## 风险与禁止项

- 不修改价格、税率、重量公式。
- 不修改收藏 key。
- 不处理前端本地解析副本，后续单独收敛。
