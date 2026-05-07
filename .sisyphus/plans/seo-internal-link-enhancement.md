# SEO 内链增强

- 状态：`已完成`
- 日期：`2026-05-07`
- 负责人：`Codex`

## 目标

- 把产品规格页、地区 SEO 页、价格查询页互相打通。
- 强化地区词、厂家词、价格表词、规格词之间的内链关系。
- 只新增可索引入口，不改变价格、税费、收藏和理论重量计算。

## 当前结论

- 地区 SEO 页独立承接搜索词，产品/规格页负责转化和更细报价。
- 内链应双向连接：规格页 -> 地区规格/地区产品页，地区页 -> 原规格页/产品页/价格和重量工具。
- 价格查询页根据当前选择品种，提供地区价格表入口。

## 涉及文件

- `src/lib/seo/localProductSeo.ts`
- `src/app/(site)/products/[slug]/[specSlug]/page.tsx`
- `src/app/(site)/steel/[slug]/page.tsx`
- `src/components/price/PricesPageTable.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/seo-roadmap.md`
- `.sisyphus/plans/seo-internal-link-enhancement.md`

## 已完成

- 新增地区 SEO 链接 helper，统一生成地区产品页和地区规格页路径。
- 产品规格页新增“地区现货报价”和“地区产品页”入口。
- 地区 SEO 页新增价格查询、理论重量查询、产品中心入口，并补充原规格报价页反向链接。
- 价格查询页新增当前品种的天津、大邱庄、静海、河北地区价格表入口。
- `npx tsc --noEmit` 通过。

## 下一步

- 发布后抽查规格页、地区页、价格查询页内链是否能正常点击。
- Search Console 有展现数据后，再决定是否把内链入口扩展到首页和产品详情页主体。

## 风险与禁止项

- 不改收藏 key、不改收藏 UX。
- 不改价格公式、税价逻辑和理论重量公式。
- 不为了堆链接在页面中加入无报价支撑的入口。
