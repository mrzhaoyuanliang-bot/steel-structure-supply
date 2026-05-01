# SEO 运行时元信息源

- 状态：`已完成`
- 日期：`2026-05-01`
- 负责人：`Codex`

## 目标

- 避免 SEO 自动任务改写 `src/utils/seo.ts` 导致服务器工作区变脏。
- 保留首页动态 SEO 元信息能力。
- 修复后台 SEO 页面手动触发入口。

## 当前结论

- `src/utils/seo.ts` 原先只被 `src/app/(site)/layout.tsx` 使用。
- 该文件由定时任务自动生成，属于运行时数据，不适合放在源码目录。
- 运行时 SEO 元信息改为读取 `public/logs/seo-meta.json`，该路径被 git 忽略，不影响拉代码和 build。

## 涉及文件

- `src/app/(site)/layout.tsx`
- `scripts/auto-seo-update.ts`
- `src/app/admin/seo/page.tsx`
- `src/utils/seo.ts`

## 已完成

- `src/app/(site)/layout.tsx` 不再 import 自动生成源码，改为读取 `public/logs/seo-meta.json`，缺失时回退到 `public/app/seo-meta.json` 和默认 SEO。
- `scripts/auto-seo-update.ts` 不再写 `src/utils/seo.ts`，改写 git 忽略的 `public/logs/seo-meta.json` 和 `public/logs/seo-log.json`。
- 后台 SEO 页面改读 `/logs/seo-meta.json`。
- 后台 SEO 手动触发入口改为实际存在的 `POST /api/seo-refresh`。
- 删除 `src/utils/seo.ts`，避免服务器定时任务改源码后阻塞拉代码和 build。
- TypeScript 类型检查和生产 build 均通过。

## 下一步

- 发布后确认生产机 `public/logs` 目录持久化，并手动触发一次 SEO 更新查看后台面板。

## 风险与禁止项

- 不改 SEO 生成内容口径，只移动写入位置。
- 不改新闻、价格、收藏和订单业务逻辑。
