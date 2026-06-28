# MySQL 连接池失序告警恢复

- 状态：`已完成`
- 日期：`2026-06-28`
- 负责人：`Codex`

## 目标

- 处理 Next dev 页面出现的 `Warning: got packets out of order` 控制台告警。
- 避免首页服务端查询因 mysql2 连接池复用失效连接而静默丢数据。
- 保持变更只在数据库连接恢复链路内，不触碰价格公式、收藏 key 和业务数据口径。

## 当前结论

- 该告警来自 mysql2 连接池协议/连接状态异常的概率高于 Prisma Client 生成本身。
- 首页 `Page` 和首页初始数据加载仍在使用 `getDB()` 的 mysql2 pool。
- 可恢复类 MySQL 连接错误应重建连接池，并对当前查询重试一次。

## 涉及文件

- `src/lib/db.ts`
- `src/app/(site)/page.tsx`
- `src/lib/homeInitialData.ts`

## 已完成

- `src/lib/db.ts` 增加可恢复 MySQL 连接池错误识别和 `resetDBPool()`。
- 首页站点设置、Banner、首页初始数据的安全查询遇到连接池失序类错误时，会重建 pool 并重试一次。
- 已通过 `npm run type-check` 和 ESLint。

## 下一步

- 重启 dev server 后刷新首页，确认 console 不再出现该 warning。
- 若其他 API 路由仍出现同类 warning，再按同一模式收口对应查询入口。

## 风险与禁止项

- 不修改 Prisma 版本和 Prisma 配置迁移。
- 不修改价格、税价、收藏、合同或报价数据逻辑。
- 不把所有 mysql2 查询一次性大范围重构为 Prisma，避免扩大风险。
