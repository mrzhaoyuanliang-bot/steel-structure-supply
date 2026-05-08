# 首页有价产品标签性能优化

- 状态：`已完成`
- 日期：`2026-05-08`
- 负责人：`Codex`

## 目标

- 检查首页数据加载链路，定位打开网页后的慢请求。
- 优化首页“收藏品种”有价产品标签接口，减少快照 JSON 解析和多品类循环查询。
- 保持首页展示口径、产品跳转和收藏行为不变。

## 当前结论

- `/` 首屏服务端响应约 0.28s，`/api/market/right-sidebar` 约 0.10s。
- `/api/home/priced-product-tags` 约 5.7s，是首页打开后的主要慢请求。
- 原接口按产品词典逐个调用 `readUnifiedSnapshotRows`，会读取并解析多类快照 JSON；标签展示只需要判断品类是否有有效价格。

## 涉及文件

- `src/app/api/home/priced-product-tags/route.ts`
- `.sisyphus/INDEX.md`

## 已完成

- 已将有价产品标签接口改为读取扁平报价表、管类价格表、型钢价格表的品类分组，避免逐品类解析快照 JSON。
- 接口耗时从约 5.7s 降到约 0.12s，返回有价产品标签正常。
- TypeScript 检查通过，in-app browser 刷新首页无控制台错误或警告。

## 下一步

- 发布后用浏览器 Network 再抽查首页首屏和 `/api/home/priced-product-tags` 耗时。

## 风险与禁止项

- 不修改收藏 key、收藏行为、重量公式、价格公式、税费逻辑和数据库字段。
- 不改变首页报价表、右侧行情接口和产品详情页口径。
