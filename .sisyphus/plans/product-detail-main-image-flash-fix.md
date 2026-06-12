# 产品详情主图微闪优化

- 状态：`已完成`
- 日期：`2026-06-12`
- 负责人：`Codex`

## 目标

- 修复从产品中心进入产品详情页时，主图加载完成后无意义微闪的问题。
- 保留缩略图和主图确实不同时的淡入过渡能力。
- 不改产品数据、价格、重量、税价、收藏和数据库逻辑。

## 当前结论

- 产品详情主图组件使用双层图片和 Framer Motion opacity 过渡。
- 当前 `thumbUrl` 多数情况下与 `mainUrl` 相同，同一张图叠两层淡入淡出会造成视觉微闪。
- 本次只在 `thumbUrl !== mainUrl` 时启用双层淡入；同图时直接渲染单张图片。

## 涉及文件

- `src/components/product-detail/ProductHeroGallery.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/product-detail-main-image-flash-fix.md`

## 已完成

- 增加 `shouldCrossFade` 判断，同图时跳过 Framer Motion 双层透明度切换。
- 保留主图 hover 轻微缩放、首图优先级和上传图 `unoptimized` 处理。

## 下一步

- 手工打开 `/products` 进入任一详情页，确认主图不再微闪。
- 切换详情页底部缩略图，确认图片切换仍正常。

## 风险与禁止项

- 不修改收藏 key、收藏交互、价格公式、税价逻辑和重量模块。
- 不调整产品详情规格解析、报价、询价等业务链路。
