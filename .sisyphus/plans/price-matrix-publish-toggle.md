# 价格矩阵上下架

- 状态：已完成
- 日期：2026-06-11
- 负责人：Codex

## 目标

- 管类矩阵列表和型钢矩阵列表支持按厂家 + 品类下架/上架。
- 下架后保留后台配置、历史快照和编辑能力，但前台不再展示该报价。
- 下架/上架后同步触发扁平报价表重建。

## 当前结论

- 发布状态挂在 `supplier_rules` 上，粒度是 `supplierId + productType`。
- 新字段为 `is_published`，默认 `TRUE`，不影响现有报价。
- 公共快照读取层过滤下架配置，后台管理列表仍展示全部配置。

## 涉及文件

- `prisma/schema.prisma`
- `src/lib/pricing/publishState.ts`
- `src/components/admin/PipeMatrixList.tsx`
- `src/components/admin/SteelMatrixList.tsx`
- `src/app/api/admin/pipe-matrix/route.ts`
- `src/app/api/admin/steel-profile/route.ts`
- `src/lib/pricing/snapshotReader.ts`
- `src/lib/pricing/priceEngine.server.ts`
- `src/app/api/public/budget-product-options/route.ts`
- `src/app/api/public/market-delta/route.ts`

## 已完成

- `supplier_rules` 增加 `is_published` 发布状态字段，默认已发布。
- 管类/型钢列表新增“下架 / 上架”按钮，下架后显示“已下架”状态，但仍可编辑和看历史快照。
- 管类/型钢后台接口新增 `PATCH`，按厂家 + 品类切换发布状态，并触发扁平报价表重建。
- `readUnifiedSnapshotRows`、报价引擎、预算选项、行情涨跌接口已过滤下架快照。
- 发布状态读取在缺少 `is_published` 字段时默认已发布，避免 DDL 执行前公共读取直接失败；切换按钮会提示先执行 DDL。

## 下一步

- 执行 SQL DDL 后运行 `npx prisma generate` 并重启服务。
- 手工下架一个管类/型钢厂家，确认前台报价消失、后台仍可编辑，再上架恢复。

## 风险与禁止项

- 不删除 `pipe_matrix`、`steel_profile_price`、`pipe_snapshot`、`steel_snapshot`。
- 不修改收藏 key 或收藏行为。
- `is_published` 缺列时读取逻辑默认视为已发布，但 PATCH 会提示先执行 DDL。
