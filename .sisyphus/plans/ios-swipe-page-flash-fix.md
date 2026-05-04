# iOS 左右滑动切页闪烁修复

- 状态：`已完成`
- 日期：`2026-05-04`
- 负责人：`Codex`

## 目标

- 减轻 iPhone Safari/PWA 左右滑动前进返回时页面闪一下的问题。
- 保持桌面端已修复的导航切页体验不回退。
- 不改变现有导航入口、业务页面和数据逻辑。

## 当前结论

- 前台分组级 loading 已删除，桌面端导航切换白屏已解决。
- iOS 仍闪一下，主要风险点是 Safari 对固定层、`transform`、`backdrop-filter` 和页面快照恢复的组合渲染。
- 需要给前台外层和固定导航加稳定背景/合成层，并在移动端避免固定导航使用 `backdrop-blur`。

## 涉及文件

- `src/app/client-layout.tsx`
- `src/components/Navbar.tsx`
- `src/app/globals.css`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/ios-swipe-page-flash-fix.md`

## 已完成

- 给前台外壳和 `main` 增加稳定背景与移动端合成层，减少 iOS 快照恢复时露底色。
- 给固定导航增加移动端稳定渲染类，并在手机端取消固定层 `backdrop-blur`，降低 Safari 手势切页闪烁。
- 手机端导航栏改为始终固定显示，不再随上滑隐藏；桌面端保留原滚动隐藏效果。
- TypeScript 类型检查已通过。

## 下一步

- 发布后用 iPhone Safari/PWA 抽查导航固定显示和左右滑动前进返回体验。

## 风险与禁止项

- 不修改收藏、价格、税价、产品数据逻辑。
- 不禁用 iOS 浏览器左右滑动手势，只降低闪屏概率。
