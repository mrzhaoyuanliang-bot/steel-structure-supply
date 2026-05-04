# 前台页面切换白屏闪烁修复

- 状态：`已完成`
- 日期：`2026-05-04`
- 负责人：`Codex`

## 目标

- 减少前台导航栏切换页面时短暂白屏/骨架屏闪烁。
- 改善手机端左右滑动前进/返回时页面闪一下的问题。
- 保持现有导航、业务页面和登录态逻辑不变。

## 当前结论

- 截图中的浅灰骨架屏来自 `src/app/(site)/loading.tsx`。
- 该文件是前台路由分组级 loading fallback，页面切换时会替换整个内容区。
- 删除该 fallback 后，Next 会倾向于保留当前页面直到目标页面准备好，避免整屏骨架闪烁。

## 涉及文件

- `src/app/(site)/loading.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/site-navigation-white-flash-fix.md`

## 已完成

- 删除前台分组级 `loading.tsx`，避免导航切换时整屏白/灰骨架屏替换内容。
- TypeScript 类型检查已通过。

## 下一步

- 发布后抽查桌面导航和手机端左右滑动切页体验。

## 风险与禁止项

- 不修改收藏、价格、税价、产品数据逻辑。
- 不改导航业务入口，只调整页面切换 fallback。
