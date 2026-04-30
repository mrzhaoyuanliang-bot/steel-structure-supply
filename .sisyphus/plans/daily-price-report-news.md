# 每日价格表新闻

- 状态：已完成
- 日期：2026-04-30
- 负责人：Codex

## 目标

- 在不破坏现有行业新闻功能的前提下，新增每日价格表新闻能力。
- 新闻正文只保存标题、摘要、分析与 SEO 信息，价格明细单独存储。
- 提供 `/price-reports` 聚合入口与独立 slug 详情页，服务 SEO 收录和客户查看历史价格。
- 详情页默认只展示前 30 条价格明细，历史查询默认最近 30 天。

## 当前结论

- 保留现有 `/news` 行业新闻列表和单规格价格新闻。
- 每日价格表新闻主入口使用 `/price-reports`，详情使用 `/price-reports/[slug]`。
- 每日生成 4 类日报：天津带钢、大邱庄方管、天津镀锌管、天津型钢。
- 数据表采用 `daily_price_reports` 与 `daily_price_report_items`，通过 `newsId` 关联现有 `news`。
- 生成脚本只在当天价格源有更新时生成日报，避免无更新时制造重复低质量页面。
- 价格表“涨跌”按上一期同类日报中同规格、同材质、同仓库的含税价差值计算。

## 涉及文件

- `prisma/schema.prisma`
- `docs/sql/daily-price-reports.sql`
- `src/lib/daily-price-reports.ts`
- `scripts/daily-price-report-news.ts`
- `src/app/(site)/news/page.tsx`
- `src/app/(site)/price-reports/page.tsx`
- `src/app/(site)/price-reports/[slug]/page.tsx`
- `src/app/(site)/price-reports/[slug]/DailyPriceReportDetailClient.tsx`
- `src/app/api/public/daily-price-reports/[reportId]/items/route.ts`
- `src/app/api/public/daily-price-reports/history/route.ts`
- `src/app/sitemap.ts`
- `package.json`

## 已完成

- 已确认功能边界与入口方案。
- 已新增 `daily_price_reports` 与 `daily_price_report_items` Prisma 模型。
- 已提供手工 SQL DDL：`docs/sql/daily-price-reports.sql`。
- 已新增 `npm run news:daily-price` 生成脚本，每日按 4 类日报生成/更新新闻、日报与明细。
- 已增加当天价格源更新校验：无当天更新则跳过生成。
- 已将涨跌计算改为对比上一期同类日报的同规格含税价。
- 已将日报数据源扩展为 `product_price_flat` + 统一快照读取器，覆盖带钢、方管、镀锌管、型钢。
- 已新增 `/price-reports` 聚合页和 `/price-reports/[slug]` 详情页。
- 已在 `/news` 行业新闻页顶部增加“每日价格表”二级入口。
- 已新增价格明细分页 API 与历史日报 API，详情页默认 30 条、历史默认 30 天。
- 已将 `/price-reports` 与日报详情纳入 sitemap，并让关联的 `/news/[id]` canonical 指向日报详情。
- 已通过 `npm run type-check`、`npm run build` 和本地 production curl 验证。
- 已生成 2026-04-30 首批四类日报。

## 下一步

- 发布后打开 `/price-reports` 检查四类日报入口。
- PM2 已按每日 09:15 运行 `npm run news:daily-price`，百度推送定时器按 09:35 执行。
- 观察 Google/Baidu 对 `/price-reports/*` 的收录表现。

## 风险与禁止项

- 不修改现有行业新闻列表的默认展示逻辑。
- 不修改收藏 / collect key 逻辑。
- 不修改价格查询接口、价格公式、税费逻辑或重量模块。
- 数据表上线需先手工执行 SQL，再运行 `npx prisma generate` 并重启服务。
