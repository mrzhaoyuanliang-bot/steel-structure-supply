# 外贸公开新闻软关闭

- 状态：已完成
- 日期：2026-07-13
- 负责人：Codex

## 目标

- 从外贸首页移除中文国内钢材价格新闻展示。
- 阻止现有公开新闻路由继续被搜索引擎索引。
- 保留后台新闻管理、数据库、API 和自动生成能力，便于未来改造成英文 Insights。

## 当前结论

- 当前新闻内容服务国内价格业务，不符合外贸站英文内容和一单一议策略。
- 首页不再请求公开新闻 API；旧公开页面保留可访问性，但统一输出 `noindex, nofollow`。

## 涉及文件

- `src/app/HomeClient.tsx`
- `src/app/(site)/news/page.tsx`
- `src/app/(site)/news/[id]/page.tsx`
- `src/app/(site)/company-news/page.tsx`
- `src/app/(site)/company-news/[id]/page.tsx`

## 已完成

- 首页新闻区、公开新闻接口请求及专用状态代码已移除，项目区直接衔接 About Us。
- `/news`、`/news/[id]`、`/company-news`、`/company-news/[id]` 均输出 `noindex, nofollow`。
- 后台新闻页面、新闻 API、数据库和自动生成逻辑保持不变。
- TypeScript、指定文件 ESLint、生产构建和运行时 HTML 验收通过。

## 下一步

- 发布后在 Google Search Console 中检查旧新闻 URL 的索引状态逐步退出。

## 风险与禁止项

- 不删除新闻数据、公开页面、后台页面或新闻 API。
- 不修改新闻自动生成、价格日报和后台管理功能。
