# 登录系统安全与状态统一

- 状态：已完成
- 日期：2026-06-11

## 目标

- 前台客户登录只接受签名 JWT，移除未签名 `gxt_user` 兼容登录入口。
- 后台管理导入源接口只接受有效管理员 JWT 或导入 token。
- 统一首页行情快照登录态判断，避免新登录 token 用户权益不生效。
- 加固短信验证码的服务端校验、过期、发送冷却和失败次数限制。

## 当前结论

- 前台主登录态为 `token` cookie；旧 `gxt_user` 不应再作为认证凭据。
- 后台主登录态为 `gxt_admin` JWT；导入扩展可继续使用 `ADMIN_IMPORT_TOKEN`。
- 验证码当前仍使用进程内存储；已加 TTL 与次数限制，但多实例一致性需要后续引入数据库或 Redis 才能彻底解决。

## 涉及文件

- `src/lib/auth/getUserFromRequest.ts`
- `src/app/api/admin/import/dqzsteel/sources/route.ts`
- `src/app/api/home/snapshots/route.ts`
- `src/app/api/home/summary/route.ts`
- `src/app/api/prices/route.ts`
- `src/app/api/public/quotes/route.ts`
- `src/app/api/public/product-price/route.ts`
- `src/app/api/public/board-price/route.ts`
- `src/app/api/public/matrix/route.ts`
- `src/lib/pricing/priceActions.ts`
- `src/lib/codeStore.ts`
- `src/app/api/auth/send-code/route.ts`
- `src/app/api/auth/verify-code/route.ts`

## 已完成

- 移除 `getUserFromRequest` 对未签名 `gxt_user` cookie 的登录 fallback。
- 移除后台导入源接口中 `gxt_admin` cookie 长度大于 10 即放行的兼容逻辑。
- 首页行情快照、首页摘要和公开报价接口改为通过统一 JWT 用户识别判断是否显示不含税价。
- 验证码发送改为短信服务返回成功后才写入服务端存储，并增加手机号格式校验、60 秒发送冷却、5 分钟有效期、5 次失败后失效。

## 下一步

- 手工验证前台登录后首页快照不含税价、后台登录后导入源配置、无效 cookie 被拒绝。
- 如生产为多实例部署，后续把验证码存储迁移到数据库或 Redis。

## 风险与禁止项

- 不修改收藏 key、收藏 UX、价格公式、税价逻辑。
- 不改 Prisma schema，不触发数据库 DDL。
- 不调整后台管理员密码来源和现有登录页面交互。
