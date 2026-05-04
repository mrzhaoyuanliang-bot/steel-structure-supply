# iOS 左右滑动切页闪烁修复

- 状态：`已暂停`
- 日期：`2026-05-04`
- 负责人：`Codex`

## 目标

- 减轻 iPhone Safari/PWA 左右滑动前进返回时页面闪一下的问题。
- 保持桌面端已修复的导航切页体验不回退。
- 不改变现有导航入口、业务页面和数据逻辑。

## 当前结论

- 前台分组级 loading 已删除，桌面端导航切换白屏已解决。
- iOS 仍闪一下，主要风险点是 Safari 对固定层、`transform`、`backdrop-filter` 和页面快照恢复的组合渲染。
- 已尝试给前台外层和固定导航加稳定背景/合成层，但对闪屏改善不明显，且影响了手机端原有导航体验。

## 涉及文件

- `src/app/client-layout.tsx`
- `src/components/Navbar.tsx`
- `src/app/globals.css`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/ios-swipe-page-flash-fix.md`

## 已完成

- 已撤回 iOS 专用外壳/导航样式，恢复手机端原有导航交互：向上滑隐藏，向下滑出现。
- TypeScript 类型检查已通过。

## 下一步

- 如继续处理 iOS 手势闪屏，需要另起方案，不再影响原导航交互。

## 风险与禁止项

- 不修改收藏、价格、税价、产品数据逻辑。
- 不禁用 iOS 浏览器左右滑动手势，只降低闪屏概率。
