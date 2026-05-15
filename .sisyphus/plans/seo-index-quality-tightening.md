# SEO 索引质量收口

- 状态：已完成
- 日期：2026-05-15
- 负责人：Codex

## 目标

- 检查 Search Console 截图中“索引量快速增长但曝光/点击偏低”的 SEO 风险。
- 收紧 sitemap 中低价值组合页提交，避免大量近似页面稀释抓取和质量信号。
- 保留用户可访问入口和内链，不影响前台询价、产品、收藏和价格逻辑。

## 当前结论

- 地区规格页 `/steel/{地区}-{品类}-{规格}` 当前没有真实地区维度报价过滤，7 个地区会生成大量只替换地名、报价相同的近似页面。
- 这类页面适合作为内链承接和用户路径，不适合继续主动提交 sitemap 并允许索引。

## 涉及文件

- `src/app/sitemap.ts`
- `src/app/(site)/steel/[slug]/page.tsx`
- `src/lib/seo/localProductSeo.ts`
- `.sisyphus/INDEX.md`

## 已完成

- sitemap 不再生成和提交地区规格组合页，避免大量近似页面继续进入索引队列。
- 地区规格页保留页面展示和内链，但 metadata 改为 `noindex, follow`。
- `listLocalSeoSitemapRoutes` 支持跳过规格页生成，减少 sitemap 构建时的多余快照读取。
- 已通过 `npm run type-check`。

## 下一步

- 发布后重新提交 sitemap。
- 在 Google Search Console 观察“已发现/已抓取但未编入索引”和索引总量变化。
- 后续如要恢复地区规格页索引，需要先补真实地区/仓库维度内容，避免只换地名。

## 风险与禁止项

- 不修改收藏 key、收藏 UX、价格公式、税价逻辑、重量公式和数据库字段。
- 不改变产品规格页 `/products/{slug}/{spec}` 的索引逻辑，避免误伤已有规格词承接页。
