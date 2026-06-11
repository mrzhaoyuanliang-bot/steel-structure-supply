# 价格矩阵逻辑加固

- 状态：已完成
- 日期：2026-06-11
- 负责人：Codex

## 目标

- 修复管类矩阵空保存可能清空旧配置的问题。
- 收口管类、型钢矩阵页的重量推导入口，避免页面散落公式。
- 修复加载无坐标配置时旧坐标残留的问题。
- 对齐型钢矩阵后台可维护品类与前台选项接口范围。

## 当前结论

- 管类矩阵保存需前后端同时校验有效价格行，后端禁止空数组进入先删后写流程。
- 页面辅助重量推导应调用 `src/lib/steelWeight.ts`，不能直接写系数公式。
- 管类支重查询应以 `pipe_weight_matrix` 为准，避免未命中矩阵后悄悄返回公式值。

## 涉及文件

- `src/components/admin/PipeMatrixCard.tsx`
- `src/components/admin/SteelProfileMatrixCard.tsx`
- `src/app/api/admin/pipe-matrix/route.ts`
- `src/app/api/public/weight-by-spec/route.ts`
- `src/app/api/public/budget-product-options/route.ts`

## 已完成

- 管类矩阵前端保存前过滤无效价格行，空矩阵或无有效价格时不提交保存。
- 管类矩阵后端在删除旧数据前校验 `rows.length`，事务内二次过滤无效行，避免空保存清库。
- 管类后端保存 `side` 时优先使用前端已换算口径，避免“4分”被解析成 `4`。
- 管类支重辅助计算改为调用 `resolveSteelWeight`，移除页面内直接公式系数。
- 型钢页圆钢/扁钢辅助重量推导改为调用 `resolveSteelWeight`，保留原规格范围文本兜底。
- 管类/型钢加载配置时显式清空缺失坐标，避免旧坐标残留。
- 管类支重查询未命中 `pipe_weight_matrix` 时不再公式兜底，返回未命中矩阵。
- 预算产品选项接口补齐扁钢、镀锌扁钢、热轧扁钢、圆钢、镀锌圆钢的型钢快照读取范围。

## 下一步

- 手工复核管类空保存、坐标回显、支重矩阵未命中、型钢选项接口。

## 风险与禁止项

- 不修改收藏 key 或收藏行为。
- 不改数据库字段、Prisma 模型和价格公式。
- 不把重量重新渲染到收藏页。
- 管类支重未命中矩阵后不再公式兜底，前台如果依赖旧兜底行为，需要补齐支重矩阵数据。
