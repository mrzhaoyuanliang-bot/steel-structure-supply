# 产品中心产品族 SEO 改造

- 状态：`已完成`
- 日期：`2026-05-01`
- 负责人：`Codex`

## 目标

- 将产品中心从“同品类多规格重复卡片”升级为“产品族聚合列表”，但可见卡片 UI 保持原口径。
- 保留现有产品详情页和规格报价表链路，第一阶段不新增规格 SEO 动态页。
- 为后续 `/products/{product}/{spec}` 规格承接页预留清晰口径：产品中心展示产品族，规格/仓库来自矩阵。

## 当前结论

- 一个产品族只在产品中心展示一个卡片，例如“热轧带钢”只展示一次。
- 产品中心卡片仍显示后台发布产品时填写的 `spec`，发布时可填写该产品族最常用规格。
- 规格与仓库不再通过重复发布产品表达，后续由详情页规格表和规格 SEO 承接页承接。
- 产品详情页现有结构可继续承接规格查询，后续再单独做规格 SEO 页。
- 第一阶段仅升级产品中心，不改变详情页、收藏、报价、税费和重量逻辑。

## 涉及文件

- `src/app/(site)/products/page.tsx`
- `src/app/(site)/products/ProductsClient.tsx`
- `src/components/ProductCard.tsx`
- `src/lib/products/productFamilyCards.ts`

## 已完成

- 已确认改造边界：本阶段只做产品中心展示聚合，不改收藏、价格、税费、重量公式。
- 新增产品族聚合工具：按 `productType` / 产品目录归并重复产品，选取代表产品卡片。
- 曾验证常用规格可从 `product_price_flat`、管类 `pipe_matrix`、规格索引 `spec_index` 与型钢 `steel_profile_price` 聚合；当前产品中心可见 UI 已按业务反馈回到发布规格显示。
- 产品中心 JSON-LD 改为输出聚合后的产品族列表，避免重复规格产品继续作为列表项出现。
- 根据首屏复核最终收敛卡片可见内容：产品中心保持原 UI 口径，只显示后台发布规格；不展示常用规格列表、材质、仓库和规格数量，避免体验变乱。
- 已通过 `npx tsc --noEmit` 与 `npm run lint`；lint 仅剩既有未使用变量 warning。

## 下一步

- 手工打开 `http://localhost:3000/products` 复核桌面端与移动端卡片展示。
- 确认产品中心体验后，另开阶段规划规格 SEO 承接页、sitemap 与 noindex/canonical 策略。

## 风险与禁止项

- 禁止修改 favorites / collect key 生成逻辑和收藏单行行为。
- 禁止修改价格公式、税费逻辑、理论重量公式和统一重量模块。
- 不按仓库或规格重复发布产品；仓库和规格作为矩阵维度展示。
- 如后续新增规格 SEO 页，需要单独规划 sitemap、canonical/noindex 与质量控制。
