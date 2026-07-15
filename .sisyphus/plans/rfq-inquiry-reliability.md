# 外贸询盘接收闭环

- 状态：待配置验收
- 日期：2026-07-13
- 负责人：Codex

## 目标

- 客户 RFQ 优先可靠写入数据库，并将新询盘通过 SMTP 邮件通知管理员。
- 后台正确显示未处理数量、完整询盘详情和图片/PDF附件。
- 增加基础防垃圾、字段长度、文件类型与大小限制。

## 当前结论

- 当前表单能可靠写入 `ContactRequest`，SMTP 配置后可发送邮件通知。
- 实际数据库 `ContactRequest.message` 已升级为 `TEXT`，Prisma Client 已重新生成。
- 后台未处理数量、列表、详情、附件和状态口径已修复；SMTP 失败不影响询盘保存。
- Next.js 16 必须使用 `proxy.ts` 才能稳定拦截后台路由；旧入口导致未登录时可读取询盘 API，属于本任务同链路 P0 修复。

## 涉及文件

- `src/app/(site)/contact/RfqForm.tsx`
- `src/app/api/contact/route.ts`
- `src/app/api/contact/submit/route.ts`
- `src/lib/contactNotification.ts`
- `src/app/api/admin/notification/contact-count/route.ts`
- `src/app/api/admin/contact-requests/route.ts`
- `src/app/api/admin/contact-requests/[id]/route.ts`
- `src/app/api/admin/contact-requests/[id]/status/route.ts`
- `src/app/admin/(auth)/contact-requests/page.tsx`
- `src/app/admin/(auth)/contact-requests/[id]/page.tsx`
- `.env.example`
- `package.json`
- `package-lock.json`
- `src/proxy.ts`
- `prisma/schema.prisma`
- `scripts/sql/20260713-contact-request-message-text.sql`

## 已完成

- 公开 RFQ 使用独立字段提交，服务端统一验证必填项、邮箱、长度、蜜罐字段、频率和附件。
- 询盘优先写入数据库；SMTP 未配置或发送失败时保留数据并记录服务端告警。
- 新增 Gmail/通用 SMTP 通知，支持 Reply-To 客户邮箱和后台附件链接。
- 后台未处理计数改为真实数据库统计，列表搜索、时间、状态、详情跳转和图片/PDF附件已修复。
- 遗留 `/api/contact/submit` 已关闭，避免绕过新接口校验。
- Next.js 16 管理员拦截已迁移到 `src/proxy.ts`；未登录 API 返回 401，后台页面跳转登录。
- TypeScript、目标 ESLint、生产构建和短内容数据库写入/清理测试通过。
- 用户已执行 `message TEXT` SQL 和 `npx prisma generate`；Codex 已通过实际数据库列信息复核。
- 询盘表单增加隐私同意，服务端强制校验并在询盘正文记录同意时间。

## 下一步

- 在部署环境配置 SMTP，提交一条完整 RFQ，确认 Gmail、后台计数、详情和附件全部正常。
- 香港服务器准备后复核上传目录持久化和邮件中的附件公网链接。

## 风险与禁止项

- 邮件失败不得回滚或掩盖已保存的询盘。
- 仅允许把 `ContactRequest.message` 从 `VARCHAR(191)` 扩为 `TEXT`，不得修改其他字段或既有询盘数据。
- 不触碰收藏、Auth/JWT、价格、合同链和重量模块。
- 生产环境必须使用 Gmail 应用专用密码或其他 SMTP 凭据，不得提交真实密码。
