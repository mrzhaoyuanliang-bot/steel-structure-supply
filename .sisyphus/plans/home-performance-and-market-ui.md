# 首页性能与行情 UI 优化

- 状态：`已完成`
- 日期：`2026-04-29`
- 负责人：`Codex`

## 目标

- 先优化首页手机端首屏白屏与行情区加载慢的问题。
- 将首页首屏必要行情/项目数据提前到服务端，减少客户端长时间骨架。
- 下一步再优化首页市场行情 UI，不改价格、收藏 key、权重逻辑。

## 当前结论

- 手机端白屏主要来自首页 `force-dynamic` 服务端查询和客户端 `/api/home/bootstrap` 慢接口叠加。
- `/api/home/bootstrap` 实测可到数秒级，首页首屏不再依赖它。
- 首页首屏服务端数据改用 `product_price_flat` 轻量读取，避免把统一快照重查询前置到 HTML。
- 行情 UI 后续按“业务中控台 / 状态判断区”方向优化。
- 行情右侧已改成“行情判断”面板，移动端可正常展示状态摘要、指标、最近快照和成交判断。
- 截图中的“市场看法 + 指数”已收敛为“市场研判”摘要模块，先给今日结论，再给判断依据和紧凑指数。

## 涉及文件

- `src/app/(site)/page.tsx`
- `src/app/HomeClient.tsx`
- `src/lib/homeInitialData.ts`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/home-performance-and-market-ui.md`

## 已完成

- 已定位首屏慢点：首页服务端动态 DB 查询、`generateMetadata`/页面重复读取站点数据、客户端 bootstrap 慢接口。
- `page.tsx` 复用站点设置 / banner 查询，并并行读取首页初始数据。
- 新增 `src/lib/homeInitialData.ts`，从扁平报价表读取首屏行情和项目卡片。
- `HomeClient` 已有首屏数据时不再立即请求 `/api/home/bootstrap`。
- 首页品类标签去掉逐个 `/api/public/matrix` 验证，避免手机端请求风暴。
- 实测首页 `/` 响应从 7 秒级回落到约 0.3 秒，手机端 DOMContentLoaded 约 0.74 秒。
- 首页市场行情右侧从空态面板改为业务判断面板；窄屏指数摘要改为整数展示，避免文字截断。
- 首页下方市场看法与指数合并，减少大面积留白和重复解释，强化采购决策视角。

## 下一步

- 后续可继续处理 Logo 404、重复站点设置 / 登录态请求等第二层性能噪音。
- 手工复核生产环境手机端首屏和行情区视觉。

## 风险与禁止项

- 不改收藏 / collect key 生成逻辑。
- 不改价格、税价、不含税公式。
- 不改权重模块和任何理论重量公式。
- 不改数据库字段或 Prisma 模型。
