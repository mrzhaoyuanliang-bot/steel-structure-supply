# 后台矩阵列表加载性能优化

- 状态：`已完成`
- 日期：`2026-06-12`
- 负责人：`Codex`

## 目标

- 优化 `/admin/prices?tab=pipe` 和 `/admin/prices?tab=steel` 首次打开时下方价格表列表加载慢的问题。
- 避免列表接口一次读取全部历史快照 JSON。
- 保持编辑、历史快照、上下架、删除等原有行为不变。

## 当前结论

- 管类列表慢的主因是 `/api/admin/pipe-matrix` 列表模式读取全部 `pipe_snapshot.snapshotJson`，当前约 308 条、31MB。
- 型钢列表慢的主因是 `/api/admin/steel-profile` 列表模式读取全部 `steel_snapshot.snapshotJson`，当前约 348 条、12MB。
- 列表只需要每个品类+厂家最新快照的来源字段；完整快照应在编辑或历史详情时按需读取。

## 涉及文件

- `src/app/api/admin/pipe-matrix/route.ts`
- `src/app/api/admin/steel-profile/route.ts`
- `.sisyphus/INDEX.md`

## 已完成

- 管类列表模式改为只查询每个 `productType + factory` 的最新 `pipe_snapshot`。
- 型钢列表模式改为只查询每个 `profileType + factory` 的最新 `steel_snapshot`。
- 草稿列表读取收敛为必要轻量字段，避免列表阶段读取每条草稿的完整 `rawJson`。
- 详情、历史快照读取仍保留完整 JSON 按需加载。

## 下一步

- 手工打开 `/admin/prices?tab=pipe` 和 `/admin/prices?tab=steel`，在 Network 中确认列表接口耗时下降。

## 风险与禁止项

- 不改收藏 key、价格公式、税价逻辑和数据库字段。
- 不删除历史快照；仅优化列表查询范围。
