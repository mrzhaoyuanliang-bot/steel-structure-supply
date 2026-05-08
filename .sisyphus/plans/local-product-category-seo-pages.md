# 地区品类 SEO 承接页

- 状态：`已完成`
- 日期：`2026-05-07`
- 负责人：`Codex`

## 目标

- 新增三层 SEO 承接页，覆盖天津、大邱庄、静海、河北、霸州、胜芳、唐山。
- 覆盖“地区 + 大品类”“地区 + 具体产品”“地区 + 具体产品 + 规格”。
- 覆盖热轧带钢、带钢、管类、型钢类，承接地区词、厂家词、价格表词和规格词。
- 页面只读取现有报价快照，不新增价格、税费、理论重量或收藏逻辑。
- 将页面加入 sitemap，方便发布后重新提交抓取。

## 当前结论

- 规格页已覆盖管类和型钢类，但地区品类词缺少独立承接 URL。
- 地区 SEO 页采用 `/steel/{area}-{topic}`、`/steel/{area}-{product}`、`/steel/{area}-{product}-{spec}` 路径，避免与 `/products/{slug}` 产品详情页冲突。
- 页面展示价格区间、报价来源、仓库/厂家、常用规格入口，并链接到具体规格页。

## 涉及文件

- `src/lib/seo/localProductSeo.ts`
- `src/app/(site)/steel/[slug]/page.tsx`
- `src/app/sitemap.ts`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/local-product-category-seo-pages.md`
- `.sisyphus/plans/seo-roadmap.md`

## 已完成

- 新增地区 SEO 数据聚合 helper，统一生成地区、大品类、具体产品、具体规格三层路由。
- 新增 `/steel/[slug]` 动态承接页，自动按路由层级渲染标题、H1、价格区间、规格入口和结构化数据。
- sitemap 已接入地区 SEO 路由，当前按真实报价规格生成约 5124 条地区 SEO URL。
- 已抽查：
  - `/steel/tianjin-hot-rolled-steel-strip`
  - `/steel/tangshan-angle-steel`
  - `/steel/tangshan-galvanized-angle-steel`
  - `/steel/tangshan-angle-steel-2-5-4-5-5`
  - `/steel/daqiu-zhuang-galvanized-square-rectangular-pipe-20x20x1-5`
- `npx tsc --noEmit` 通过。
- 已优化前台展示文案：移除“本页用于承接”“覆盖关键词”“原规格报价页”等内部 SEO 话术，改为客户可理解的采购与报价表达。

## 下一步

- 发布后重提 sitemap。
- 抽查 Google Search Console 中地区词、厂家词、规格词的抓取和展现。
- 根据展现词再决定厂家/来源页和价格表聚合页的下一阶段清单。

## 风险与禁止项

- 不改价格公式、不改税费逻辑、不改理论重量模块。
- 不改收藏 key 或收藏 UX。
- 不生成无报价支撑的薄页面；后续扩展厂家页、地名细分页需按计划分阶段做。
