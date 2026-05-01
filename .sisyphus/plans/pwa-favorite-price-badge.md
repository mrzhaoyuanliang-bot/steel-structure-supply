# PWA 收藏价格红点提醒

- 状态：`已完成`
- 日期：`2026-05-01`
- 负责人：`Codex`

## 目标

- 关闭收藏产品价格更新后的后台短信/系统通知推送。
- 已安装 PWA 时，收藏夹价格有更新后只在 PWA 图标显示红点，不显示数字。
- 用户打开收藏页后清除未读状态与 PWA 图标红点。

## 当前结论

- 收藏价格变化判断复用现有收藏列表快照轮询，不改收藏 key 和收藏行为。
- PWA 图标红点使用浏览器 Badging API；不支持该 API 的浏览器会保留站内收藏入口红点作为降级。
- 后台短信推送入口需要同时关闭自动任务、价格同步触发和后台手动接口。
- 系统 Notification 弹窗与通知授权请求已移除，只保留红点提醒。

## 涉及文件

- `package.json`
- `scripts/auto-favorite-price-alert.ts`
- `src/lib/pricing/flatPrice.ts`
- `src/app/api/admin/favorite-price-alert/run/route.ts`
- `src/components/Navbar.tsx`
- `public/service-worker.js`

## 已完成

- `dev/start` 不再自动启动收藏价格短信任务。
- 价格扁平表更新后不再触发收藏价格短信。
- 后台手动触发接口返回“已关闭”，脚本入口执行时也只记录关闭状态。
- 收藏价格变化后，已安装 PWA 使用无数字 Badge 红点提醒；进入收藏页后清除。
- TypeScript 类型检查通过。

## 下一步

- 发布后在支持 Badging API 的已安装 PWA 上手工验证图标红点出现与清除。

## 风险与禁止项

- 不修改收藏 key 生成逻辑。
- 不修改收藏单行收藏 UX/行为。
- 不改价格公式、税价逻辑或数据库字段。
