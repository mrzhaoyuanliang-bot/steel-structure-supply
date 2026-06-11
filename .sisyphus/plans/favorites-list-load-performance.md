# 收藏列表加载性能优化

- 状态：`已完成`
- 日期：`2026-06-11`

## 目标

- 检查 `/favorites` 收藏列表比价格表加载慢的原因。
- 减少收藏页首屏重复请求和后端重复快照解析。
- 不改变收藏 key、收藏/取消行为、价格公式和数据库字段。

## 当前结论

- 收藏页接口已返回价格字段，但页面仍会按 key 再请求 `/api/public/quotes`，造成首屏重复查价。
- 导航栏价格红点同步在 `/favorites` 页面也会请求 `/api/favorites/list`，与页面首屏请求并发。
- `/api/favorites/list` 即使扁平价格表已命中，也会继续回读快照兜底，增加接口耗时。

## 涉及文件

- `src/app/api/favorites/list/route.ts`
- `src/app/(site)/favorites/page.tsx`
- `src/components/Navbar.tsx`
- `src/lib/api.ts`
- `.sisyphus/INDEX.md`

## 已完成

- `/api/favorites/list` 补充返回重量字段，收藏页不再为同一批 key 额外请求 `/api/public/quotes`。
- `/api/favorites/list` 只在扁平价格表和基础匹配都未命中时回读快照兜底，减少接口重复解析。
- 导航栏收藏价格红点同步在 `/favorites` 及其子页面暂停，避免与收藏页首屏请求并发抢同一接口。
- `npx tsc --noEmit` 已通过；本地浏览器打开 `/favorites` 未登录态无前端报错。

## 下一步

- 使用已登录账号打开 `/favorites`，在 Network 中确认首屏不再出现 `/api/public/quotes`，且收藏列表字段正常。

## 风险与禁止项

- 不修改收藏 key 生成逻辑。
- 不改变单行收藏 UX/行为。
- 不修改价格公式、税价逻辑、数据库字段或 Prisma model 命名。
