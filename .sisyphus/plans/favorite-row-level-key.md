# 收藏精确到报价行

- 状态：`已完成`
- 日期：`2026-06-11`
- 负责人：`Codex`

## 目标

- 收藏按钮点击哪一行，就只收藏这一条报价行。
- 同规格、同材质、不同仓库允许分别收藏。
- 批量回填、单条检查、取消收藏都按完整行 key 判断。

## 当前结论

- 当前报价行 key 已包含仓库维度，例如 `P|...|T:...|M:...|W:...`。
- 收藏语义应以完整 key 为准，不再用不含仓库的 baseKey 判断等价收藏。

## 涉及文件

- `src/app/api/favorites/toggle/route.ts`
- `src/app/api/favorites/check/route.ts`
- `src/app/api/favorites/check-batch/route.ts`
- `src/lib/pricing/unifiedSnapshot.ts`
- `src/lib/SPEC_CONVENTION.md`

## 已完成

- 单条收藏检查改为只按完整报价行 key 判断，不再用不含仓库的 baseKey 兜底。
- 批量收藏状态回填改为只按传入的完整 key 命中，避免同规格不同仓库互相点亮。
- 取消收藏只删除当前完整 key，不再联动删除同规格 baseKey。
- 同步更新收藏 key 文档和统一快照注释，明确收藏精确到仓库报价行。

## 下一步

- 手工打开价格详情页，分别收藏同规格不同仓库的多行，确认按钮状态和收藏页列表都按行区分。

## 风险与禁止项

- 不修改价格、税率、规格解析和重量公式。
- 不重命名数据库字段或 Prisma 模型。
- 不迁移历史收藏数据；历史不含仓库 key 先保持原样。
