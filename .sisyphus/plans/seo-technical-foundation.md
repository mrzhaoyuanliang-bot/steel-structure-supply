# SEO 技术基础收口

- 状态：已完成
- 日期：2026-04-30
- 负责人：Codex

## 目标

- 统一搜索引擎入口，减少 `www` 与裸域重复收录风险。
- 补齐核心公开页的 sitemap 与 canonical 信号。
- 提升新闻详情、产品详情、项目详情的基础 SEO 元信息质量。

## 当前结论

- 百度 API 推送脚本默认读取线上 `sitemap.xml`，提交链路本身可解析 URL。
- Google 验证文件 `public/isaec.txt` 线上可访问，内容为 `ganstar`。
- 线上 `sitemap.xml` 当前可访问且包含 85 条 URL，但缺少部分可访问栏目页。
- `www.gangxintong.com` 当前没有 301 到 `gangxintong.com`，存在重复入口风险。

## 涉及文件

- `next.config.ts`
- `src/app/sitemap.ts`
- `src/app/(site)/products/[slug]/page.tsx`
- `src/app/(site)/news/[id]/page.tsx`
- `src/app/(site)/company-news/[id]/page.tsx`
- `src/app/(site)/projects/[code]/page.tsx`

## 已完成

- 已完成提交文件与线上可访问性检查。
- 已增加 `www.gangxintong.com` 到 `gangxintong.com` 的永久跳转规则。
- 已补齐 sitemap 中的 `/products/caogang`、`/company-news`、`/standards`、`/weights`。
- 已给产品详情、新闻详情、公司新闻详情、项目详情补充 canonical 与基础开放图谱元信息。
- 已通过 `npm run type-check`、`npm run build` 和本地 production curl 验证。

## 下一步

- 发布到生产环境后，重新抓取 `https://www.gangxintong.com/products` 确认跳转生效。
- 在 Google Search Console 重新提交 sitemap，并观察 7 到 14 天索引变化。
- 确认生产服务器百度推送日志与 state 文件是否持久化。

## 风险与禁止项

- 不修改收藏 / collect key 逻辑。
- 不修改价格、税费、重量公式或产品规格归一化核心逻辑。
- 不引入数据库字段变更。
