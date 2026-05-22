# 站点 Logo 更新

- 状态：`已完成`
- 日期：`2026-05-22`

## 目标

- 用用户提供的新钢信通图标替换站点默认 Logo。
- 同步 PWA 安装图标、maskable icon 和 SEO 结构化数据中的默认 Logo。
- 保持现有后台设置 `logo_url` 覆盖逻辑，不改后台上传与数据库字段。

## 当前结论

- 默认站点展示和 SEO Logo 入口改为透明背景 PNG：`public/logo.png`。
- PWA 安装图标继续使用带白底的 PNG，避免手机桌面和 maskable 裁切出现不可控底色。
- PWA 图标入口为 `public/icons/icon-192.png`、`public/icons/icon-512.png`、`public/icons/maskable-icon.png`。
- 导航、联系页、后台 SEO PDF 已通过默认 Logo 路径读取，无需改交互逻辑。

## 涉及文件

- `public/images/logo.webp`
- `public/logo.webp`
- `public/images/logo.png`
- `public/logo.png`
- `public/icons/icon-192.png`
- `public/icons/icon-512.png`
- `public/icons/maskable-icon.png`
- `src/app/favicon.ico`
- `public/service-worker.js`
- `src/components/Navbar.tsx`
- `src/app/(site)/contact/page.tsx`
- `src/app/admin/seo/page.tsx`
- `src/app/(site)/page.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/site-logo-refresh.md`

## 已完成

- 已确认当前分支为 `feature/inventory-v2`，可修改。
- 已定位导航、联系页、PWA manifest、service worker 缓存、基础 metadata、首页 JSON-LD 和后台 SEO PDF 的 Logo 引用。
- 已生成 `public/logo.png` 作为可追踪透明背景默认大图，并同步更新本地兼容路径 `public/images/logo.png`。
- 已保留 `public/logo.webp` 和 `public/images/logo.webp` 作为带白底兼容资源。
- 已覆盖 PWA `192x192`、`512x512` 和 maskable 图标，maskable 图标保留安全边距。
- 已用透明背景的新 Logo 生成浏览器标签页 `favicon.ico`，包含 16/32/48/64/128/256 多尺寸。
- 已将 metadata 的浏览器 `icons.icon` 指向透明背景 `/logo.png`；Apple/PWA 图标继续使用白底版本。
- 已将导航、联系页、后台 SEO PDF、首页 JSON-LD 默认 Logo 指向 `/logo.png`。
- 已将 `/logo.png` 加入 service worker 预缓存。
- 已运行 `npm run type-check`，TypeScript 检查通过。

## 下一步

- 发布后在桌面端、移动端和已安装 PWA 上确认图标缓存已刷新。
- 运行类型检查或构建验证。

## 风险与禁止项

- 不修改后台设置上传逻辑和数据库字段。
- 不改收藏、价格、重量等高风险业务逻辑。
