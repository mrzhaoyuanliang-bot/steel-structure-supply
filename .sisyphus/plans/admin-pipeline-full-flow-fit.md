# 后台交易看板完整链路适配

- 状态：已完成
- 日期：`2026-04-30`

## 目标

- 后台交易看板里的合同链路图完整展示，不再裁掉右侧链路。
- 保留节点点击进入对应前台单据详情的现有逻辑。

## 当前结论

- 后台使用 `FlowProgress` 的 `board` 变体。
- 原先 `board` 变体跳过自动适配，并且桌面视口使用 `overflow-hidden`，窄容器下会裁掉右侧内容。

## 涉及文件

- `src/components/pipeline/FlowProgress.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/admin-pipeline-full-flow-fit.md`

## 已完成

- 让 `board` 变体也参与自动 fit 计算。
- 后台看板链路视口改为可完整展示内容，避免右侧利润/采购链被裁剪。

## 下一步

- 手工打开后台交易看板，确认链路图完整展示且节点点击可进入对应页面。

## 风险与禁止项

- 不改链路数据生成逻辑。
- 不改节点 href、状态判断或前台合同链路展示业务口径。
