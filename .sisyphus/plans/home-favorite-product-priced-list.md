# 首页收藏品种按有价产品展示

- 状态：`已完成`
- 日期：`2026-05-05`
- 负责人：`Codex`

## 目标

- 修复首页“① 收藏品种”显示产品不全的问题。
- 恢复“只有价格的产品才显示”的口径。
- 避免型钢类产品被已发布产品列表的前 12 个截断挤掉。

## 当前结论

- 当前首页标签来自 `/api/products` 已发布产品列表，不是价格快照口径。
- 本地统一价格快照中已有槽钢、角钢、H 型钢、工字钢等型钢类有效价格。
- 首页应按统一价格快照是否存在有效价格生成标签。

## 涉及文件

- `src/app/api/home/priced-product-tags/route.ts`
- `src/app/HomeClient.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/home-favorite-product-priced-list.md`

## 已完成

- 新增首页 priced product tags API，按统一价格快照判断产品是否有有效价格。
- 首页“① 收藏品种”改为读取有价产品标签，不再使用 `/api/products` 已发布产品前 12 个。
- 本地口径验证已返回槽钢、角钢、H 型钢、工字钢等型钢类产品。
- TypeScript 类型检查已通过。

## 下一步

- 发布后打开首页，确认“① 收藏品种”包含有价型钢类产品。

## 风险与禁止项

- 不修改收藏 key、收藏 UX、价格公式、税价逻辑。
- 不改变统一价格快照读取口径，只复用现有 `readUnifiedSnapshotRows` 判断是否有价。
