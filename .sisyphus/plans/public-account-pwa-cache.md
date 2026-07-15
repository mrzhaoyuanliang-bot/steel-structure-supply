# 外贸公开账号入口软关闭与 PWA 缓存修复

- 状态：已完成
- 日期：2026-07-13
- 负责人：Codex

## 目标

- 从外贸公开导航隐藏收藏、登录和账号入口，收敛到 RFQ 转化路径。
- 保留原收藏、登录和业务链代码，不删除路由、API、数据库或历史数据。
- 使用版本化 PWA 图标地址，避免浏览器长期命中旧图标缓存。

## 当前结论

- 外贸公开产品详情已使用无收藏入口的 `ExportProductView`。
- Navbar 仍展示收藏和登录，并运行登录检查及收藏价格轮询，需要随公开入口一起停用。
- 服务器已返回新图标，但旧图标地址设置了长期 immutable 缓存，必须更换资源 URL。

## 涉及文件

- `src/components/Navbar.tsx`
- `src/app/layout.tsx`
- `public/manifest.json`
- `public/service-worker.js`
- `public/icons/gxt-icon-192-v1.png`
- `public/icons/gxt-icon-512-v1.png`
- `public/icons/gxt-maskable-v1.png`
- `public/brand/README.md`

## 已完成

- Navbar 通过单一 `PUBLIC_ACCOUNT_FEATURES_ENABLED` 开关隐藏公开收藏、登录和账号入口。
- 开关关闭时不再执行 Navbar 登录检查、PWA 收藏状态监听或收藏价格轮询；原实现、路由和 API 保留。
- manifest、Apple Touch Icon 和自定义 Service Worker 已切换到版本化 GXT 图标 URL，并升级缓存名。
- TypeScript、目标 ESLint、生产构建、Sisyphus 一致性和运行态资源检查通过。
- `localhost:3000/contact` 实际 HTML 不包含 `Saved Quotes` 或 `Sign In`，三个新版图标均返回 200。

## 下一步

- 已安装旧 PWA 时卸载旧应用、清理站点数据后重新安装，确认操作系统图标刷新。
- 后续如需开放外贸客户账号，先重新设计独立的询盘/客户门户权限，再启用公开开关。

## 风险与禁止项

- 不删除或修改收藏 key、单行收藏行为、收藏 API、Auth/JWT、合同链路和数据库。
- 只关闭外贸公开入口及对应 Navbar 后台请求；后续恢复时应可通过单一开关重新启用。
- 已安装旧 PWA 可能仍需用户卸载后重新安装，不能依赖代码强制替换操作系统图标缓存。
