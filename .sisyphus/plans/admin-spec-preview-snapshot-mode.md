# 后台规格透视支持管类型钢快照

- 状态：已完成
- 日期：2026-06-11
- 负责人：Codex

## 目标

- 后台规格透视页对基础价继续保留矩阵审计能力。
- 管类、型钢切换为快照透视模式，展示 snapshotJson 的真实规格、重量、价格字段。
- 避免把管类/型钢误标为审计失败或套用基础价审计文案。

## 当前结论

- 基础价来自 `product_base_price.specJson`，适合做报价引擎重算审计。
- 管类来自 `pipe_snapshot.snapshotJson`，型钢来自 `steel_snapshot.snapshotJson`，适合做快照行透视，不适合复用基础价审计。
- 管类/型钢解析应复用统一快照归一函数，避免后台透视和前台查价口径分叉。

## 涉及文件

- `src/app/api/admin/spec-json/route.ts`
- `src/app/admin/spec-preview/[id]/page.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/admin-spec-preview-snapshot-mode.md`

## 已完成

- `/api/admin/spec-json` 的管类、型钢分支改为复用统一快照归一函数，避免后台透视和前台查价口径分叉。
- 管类、型钢返回快照透视字段：规格、厚度、材质、重量、支/件、含税价、不含税价。
- 后台透视页按 `snapshotType` 分流：基础价显示矩阵审计，管类/型钢显示快照透视。
- 下拉选择改为 `snapshotType:id`，避免 `pipe_snapshot`、`steel_snapshot`、`product_base_price` 出现相同数字 ID 时选错表。

## 下一步

- 手工打开 `/admin/spec-preview/[id]`，从下拉分别选择管类、型钢、基础价，确认三类展示模式正确。
- 如后续要看更细导入质量，可单独增加“字段缺失/价格为 0”诊断面板。

## 风险与禁止项

- 不修改前台查价、收藏 key、价格公式和税价计算。
- 不新增理论重量公式，只展示快照已有重量字段。
- 不改数据库结构。
