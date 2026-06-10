# 首页打开速度优化

- 状态：`已完成`
- 日期：`2026-06-10`
- 负责人：`Codex`

## 目标

- 检查首页电脑端和手机端打开速度，定位首屏慢点。
- 优先处理首页首屏图片、重复请求、无必要预取等低风险性能问题。
- 保持首页报价、收藏、登录查看不含税价等业务逻辑不变。

## 当前结论

- 本地生产构建下，首页是动态 SSR，HTML TTFB 约 0.5-0.7s。
- 默认首页 hero 图约 1.8MB，手机慢网下会显著拖慢 load。
- Navbar 默认 Logo 使用 281KB PNG，页面实际只展示 40px，可改用已有 WebP。
- 首页挂载后存在重复登录态、站点设置与导航预取请求，会增加手机端首屏压力。

## 涉及文件

- `src/app/HomeClient.tsx`
- `src/components/Navbar.tsx`
- `next.config.ts`
- `.sisyphus/INDEX.md`

## 已完成

- 已完成桌面端和手机慢网模拟测速，确认主要优化点。
- 默认首页 hero 从 1.8MB 图切换为已有 169KB WebP 图，显著降低手机端首屏图片下载压力。
- Navbar 默认 Logo 从 PNG 切换为已有 WebP，默认 Logo 请求从约 281KB 降到约 25KB。
- 重新用透明 PNG 导出 `logo.webp`，修复首页导航 Logo 白底问题，透明 WebP 约 28KB。
- 首页报价表登录态检查改为空闲后执行，避免首屏阶段和图片/JS 抢资源。
- 关闭 Navbar 与首页内部 Link 的自动预取，减少首页加载后对动态页面的后台 RSC 请求。
- 为 `/images`、`/home-doc-previews`、`/icons` 增加长期缓存头。
- 线上如缺少小版默认 hero 图，会自动退回线上已有的旧版 hero 图，避免首页 Banner 空白。
- 已通过 `npm run type-check` 和 `npm run build`。

## 下一步

- 发布前用真机复核首页默认 hero 视觉和透明 Logo 显示是否符合预期。
- 如继续优化，可单独评估全站 `/api/auth/me` 与 `/api/site-settings` 重复请求收敛。

## 风险与禁止项

- 不修改收藏 key、收藏 UX、价格公式、税价逻辑、数据库字段或 Prisma 模型。
- 不改变登录判定语义，只降低首页首屏阶段请求竞争。
- 不切换 OSS，仍使用本地 `public` 静态资源。
