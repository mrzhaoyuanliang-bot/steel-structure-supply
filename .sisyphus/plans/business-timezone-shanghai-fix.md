# 业务时间固定上海时区

- 状态：已完成
- 日期：2026-06-03

## 目标

- 解决签合同、生成 PDF、接口返回时间有时显示为 UTC 而不是 `+08:00` 的问题。
- 将合同链路自动创建/更新时间、合同编号日期前缀、PDF 预览 fallback 时间统一到上海时间。
- 固定 mysql2 连接会话时区为 `+08:00`，降低 SQL `NOW()` 和日期读取漂移风险。

## 当前结论

- 项目已有 `src/lib/date.ts` 作为业务日期入口，本次沿用该模块扩展上海时间工具。
- 合同链路不再依赖 `new Date().toISOString()` 作为 fallback，也不再在合同写入 SQL 中使用 `NOW()`。
- MySQL 查询返回到 Node 后仍可能以 JS Date 的 UTC 形式展示；接口层会再格式化为 `+08:00` 业务字符串。

## 涉及文件

- `src/lib/date.ts`
- `src/lib/db.ts`
- `src/lib/contracts.ts`
- `src/components/favorites/ContractEditor.tsx`

## 已完成

- `toBusinessIsoString()` 改为输出 `YYYY-MM-DDTHH:mm:ss.SSS+08:00`。
- 新增 `nowBusinessIsoString()`、`formatDateKeyInShanghai()`、`toShanghaiSqlDateTime()` 等统一工具。
- 合同编号日期前缀改用上海日期。
- 合同创建、更新、合同项重建、合同完结、客户档案 upsert 的自动时间改为上海时间字符串参数。
- 合同 PDF/预览的临时时间 fallback 改为上海时间字符串。
- mysql2 pool 增加 `timezone: "+08:00"` 并在新连接上执行 `SET time_zone = '+08:00'`。
- `npm run type-check` 已通过。

## 下一步

- 手工新建并确认一份合同，检查合同编号日期、详情页时间、PDF 签章日期是否符合北京时间。
- 生产发布后重启 Node/Next 进程，确保连接池重新建立并应用 MySQL 会话时区。

## 风险与禁止项

- 不修改 Prisma schema，不新增 DDL。
- 不改收藏 key、价格公式、税率逻辑、重量公式。
- 旧数据不会批量改写；本次保证新生成和接口格式化口径统一。
