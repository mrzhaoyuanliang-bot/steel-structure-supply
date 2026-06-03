# 后台数据仪表盘口径统一

- 状态：已完成
- 日期：2026-06-03

## 目标

- 统一后台数据仪表盘访问、UV、趋势、漏斗、设备分布的统计来源和口径。
- 今日收藏改为读取真实 `favorites` 表新增记录。
- 今日询价改为读取真实线索表，避免把电话/微信点击误称为询价。
- 保留行为热度数据，但明确作为点击/访问辅助指标。

## 当前结论

- 仪表盘入口 `/admin/dashboard` 读取 `/api/dashboard/kpis` 和 `/api/dashboard/overview?days=7`。
- 当前汇总逻辑集中在 `src/lib/metrics/summary.ts`。
- 原逻辑中 PV/趋势来自 `behavior_daily_stats.view_time`，UV/设备来自 `user_behavior`，收藏部分混用行为表和真实收藏表。

## 涉及文件

- `src/lib/metrics/summary.ts`
- `src/app/admin/(auth)/dashboard/page.tsx`
- `src/components/dashboard/FunnelPanel.tsx`
- `src/components/FavoriteButton.tsx`
- `src/app/(site)/products/[slug]/ProductClientView.tsx`

## 已完成

- 后台 PV 与最近 7 天访问趋势改为读取 `user_behavior` 页面访问事件。
- UV、设备分布、浏览器分布改为同一访问事件口径下按访客去重。
- 今日新增收藏改为读取真实 `favorites.createdAt`。
- 今日新增线索与线索转化率改为读取真实 `ContactRequest`。
- 线索漏斗改为“访问 UV → 收藏用户 → 新增线索”的同窗口口径。
- 收藏成功后补充 `favorite` 行为上报，仅用于热门产品/AI 大屏热度，不改变收藏 key 和后端收藏规则。
- `npm run type-check` 已通过。

## 下一步

- 发布或本地启动后，手工打开 `/admin/dashboard` 核对数值和文案。
- 如需要把 AI 大屏也完全改为业务漏斗，可另起任务同步文案与提示词。

## 风险与禁止项

- 不修改收藏 key 生成逻辑。
- 不修改价格、税费、理论重量、数据库字段名。
- 不把收藏页重量展示或收藏 UX 行为改回去。
- 若后续需要新增数据库字段，必须先给出手工 SQL DDL。
