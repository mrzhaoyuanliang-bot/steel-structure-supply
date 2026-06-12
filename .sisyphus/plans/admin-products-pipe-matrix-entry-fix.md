# 后台产品列表管类矩阵入口修复

- 状态：`已完成`
- 日期：`2026-06-12`
- 负责人：`Codex`

## 目标

- 修复后台产品管理列表中点击方管/方矩管“矩阵”却提示“该产品暂无基础价配置”的问题。
- 管类产品进入价格快照透视页，用于检查前台查价数据是否正确。
- 不改管类矩阵数据、价格公式、重量公式、税价逻辑和数据库结构。

## 当前结论

- 后台产品页的矩阵入口统一查询 `/api/admin/base-prices`，只适合基础价格类产品。
- 方管/方矩管属于管类快照，数据走 `pipe_snapshot.snapshotJson`，没有基础价记录时不应拦截。
- 本次按产品目录分类分流：管材查找最新 pipe 快照后跳转 `/admin/spec-preview/[snapshotId]`。

## 涉及文件

- `src/app/admin/(auth)/products/page.tsx`
- `src/app/admin/spec-preview/[id]/page.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/admin-products-pipe-matrix-entry-fix.md`

## 已完成

- 产品管理页矩阵入口识别管材后，通过 `/api/admin/spec-json?list=suppliers` 查找当前品类的最新 pipe 快照。
- 找到快照后跳转 `/admin/spec-preview/[snapshotId]?snapshotType=pipe&productType=...`，进入价格快照透视页。
- `spec-preview` 首次读取 URL 中的 `snapshotType`，避免管类快照首屏误显示为普通规格矩阵。
- 若没有对应快照，提示“该产品暂无价格快照数据”。

## 下一步

- 手工打开 `/admin/products`，点击方管/镀锌方矩管的“矩阵”，确认进入价格快照透视页。

## 风险与禁止项

- 不改收藏、价格计算、税价、重量模块和 Prisma 数据结构。
- 不改管类矩阵保存/删除/发布逻辑。
