# 外贸站上线前信任、合规与质量验收

- 状态：已完成，待外部配置
- 日期：2026-07-15
- 负责人：Codex

## 目标

- 补齐英文隐私政策、RFQ 隐私同意和公开错误页。
- 建立外贸核心浏览与询盘 E2E，替代国内站旧测试作为上线依据。
- 提供可重复执行的上线环境检查，提前暴露域名、SMTP、数据库与上传目录问题。

## 当前结论

- `ContactRequest.message` 已在实际数据库升级为 `TEXT`，Prisma Client 已重新生成。
- 香港服务器、新数据库、SMTP 凭据、Google 验证码仍属于上线前外部配置。
- 外贸公开 Footer 只保留 WhatsApp 与邮箱；中国手机号和 WeChat 不再公开展示。

## 涉及文件

- `src/app/(site)/privacy/page.tsx`
- `src/app/(site)/contact/RfqForm.tsx`
- `src/app/api/contact/route.ts`
- `src/app/not-found.tsx`
- `src/app/error.tsx`
- `src/app/global-error.tsx`
- `src/components/Footer.tsx`
- `e2e/foreign-trade-core.e2e.ts`
- `scripts/check-foreign-trade-launch.ts`

## 已完成

- 已核验实际数据库 `ContactRequest.message` 为 `TEXT NULL`。
- 新增英文 Privacy Policy、Footer 法律入口和 RFQ 必选隐私同意；服务端拒绝绕过同意的请求。
- 根错误页、全局错误页和 404 页面已改为英文，404 明确 `noindex`。
- Footer 已移除公开中国手机号和 WeChat，只保留 WhatsApp `+44 7761 220242` 与邮箱。
- 本地公开域名配置已切换为 `https://mysteelhub.com`，sitemap 增加 Privacy Policy。
- 新增 `npm run launch:check`，检查域名、数据库字段、SMTP、Google 验证和上传目录。
- 新增外贸核心 E2E；桌面 Chromium 与 mobile-chrome 共 4 条测试通过。
- TypeScript、目标 ESLint 和 Next.js 生产构建通过。

## 下一步

- 配置 SMTP 后执行真实 Gmail、附件、后台计数和详情验收。
- 获得 Google Search Console 验证码后配置并运行 `npm run launch:check`。
- 香港服务器准备后执行部署、DNS、HTTPS、备份和回滚验收。

## 风险与禁止项

- 不改后台中文界面，不改收藏、价格、合同、重量、Auth 与数据库模型命名。
- 不伪造 SMTP、Google Search Console 或服务器配置。
- E2E 不向真实邮箱发送测试询盘，不在自动测试中写入生产数据。
