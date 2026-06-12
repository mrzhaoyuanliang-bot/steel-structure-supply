# iOS 产品中心手势返回闪烁修复

- 状态：`已完成`
- 日期：`2026-06-12`
- 负责人：`Codex`

## 目标

- 修复 iPhone 从产品详情页右滑返回产品中心时，产品列表区域短暂闪一下的问题。
- 保持 Android/Chrome 当前表现不变。
- 不改产品数据、价格、税价、收藏和导航业务逻辑。

## 当前结论

- 录屏显示闪烁发生在返回产品中心中部列表位置。
- 产品中心列表使用 Framer Motion 的入场、退出和布局动画；iOS Safari 手势返回/bfcache 恢复时可能重新触发这些动画。
- 本次方案只在 iOS 触摸设备上关闭产品中心列表的入场/布局动画，避免影响全站导航交互。

## 涉及文件

- `src/app/(site)/products/ProductsClient.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/ios-product-center-swipe-back-flash-fix.md`

## 已完成

- iOS 触摸设备上关闭产品中心标题、空状态、列表网格和卡片外层的 Framer Motion 入场/布局动画。
- 非 iOS 设备挂载后继续开启列表动画，尽量保持 Android/桌面原体验。
- TypeScript 类型检查已通过。

## 下一步

- 发布后用 iPhone Safari/PWA 手势返回复核。

## 风险与禁止项

- 不修改收藏、价格、税价、产品数据逻辑。
- 不禁用 iOS 浏览器左右滑动手势。
- 不回到全站外壳/导航层面的修复方案，避免影响手机端导航交互。
