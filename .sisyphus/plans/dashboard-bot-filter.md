# 后台仪表盘爬虫过滤

- 状态：`已完成`
- 日期：`2026-06-09`
- 负责人：`Codex`

## 目标

- 后台仪表盘 PV/UV 默认使用过滤明显爬虫后的真实访客口径。
- 新行为埋点写入时跳过明显 bot UA，减少后续脏数据。
- 不删除历史行为数据，先通过查询口径修正历史展示。

## 当前结论

- 当前 `PV 156` 里混入明显爬虫，如 `YisouSpider`、`Sogou web spider`、`HeadlessChrome`。
- 仪表盘趋势、PV/UV、设备、浏览器、漏斗应默认过滤 bot UA。

## 涉及文件

- `src/lib/botDetection.ts`
- `src/app/api/behavior/route.ts`
- `src/lib/metrics/summary.ts`
- `.sisyphus/INDEX.md`

## 已完成

- 新增共享 bot UA 判断工具。
- 行为采集 API 对明显爬虫返回 skipped，不再写入普通行为表和日汇总。
- 后台仪表盘 raw 行为查询增加 bot UA 过滤，历史 PV/UV 趋势可即时按过滤口径展示。
- `/api/dashboard/overview?days=7` 验证通过，2026-06-08 PV 从 156 修正为 72。
- `/api/behavior` 使用 `YisouSpider` UA 验证返回 `skipped: true`。

## 下一步

- 发布后观察仪表盘 PV/UV 是否回落到合理区间。

## 风险与禁止项

- 不删除历史数据。
- 不把爬虫统计写入业务 KPI；如后续需要，可单独增加“爬虫访问”分析面板。
- bot 识别基于 UA 关键字，无法识别所有伪装成人类浏览器的自动化访问。
