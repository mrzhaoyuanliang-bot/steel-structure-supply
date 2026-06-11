# 钢材智能查询页性能优化

- 状态：`查询入口收口完成，待手动 DDL、历史同步与线上验收`
- 日期：`2026-06-10`

## 目标

- 检查钢材智能查询页的数据来源和拉取方式。
- 减少首屏不必要请求，让品类切换和首次加载更快。
- 不改价格、含税/不含税、收藏 key、理论重量等高风险业务口径。

## 当前结论

- 页面主数据来自 `/api/public/matrix`，按当前品类、搜索词、排序和分页返回行情矩阵。
- 品类按钮来自 `/api/products` 的已发布产品列表；首屏不需要逐个品类请求矩阵接口来判断是否有数据。
- 快照型产品一次读取过多历史快照会拖慢部分管类、型钢类品类，接口应只读取足够覆盖当前查询的候选数据。
- 管类和普通型钢可通过预同步到 `product_price_flat` 加速，前台继续保持“扁平表优先、无数据回退快照”的安全路径。
- 详情页最佳价、旧产品价接口、智能查价候选列表已统一为 `product_price_flat` 优先，缺失时再回退统一快照读取。
- 本次只补齐扁平表展示必需字段和同步链路，不改快照表、不改价格公式、不改收藏 key。

## 涉及文件

- `src/components/price/PricesPageTable.tsx`
- `src/app/api/public/matrix/route.ts`
- `src/app/(site)/products/page.tsx`
- `prisma/schema.prisma`
- `src/lib/pricing/basePricePublish.ts`
- `src/lib/pricing/flatPrice.ts`
- `src/app/api/admin/pipe-matrix/route.ts`
- `src/app/api/admin/steel-profile/route.ts`
- `src/app/api/public/quotes/route.ts`
- `src/app/api/favorites/list/route.ts`
- `src/lib/pricing/flatPriceQuery.ts`
- `src/app/api/public/board-price/route.ts`
- `src/app/api/public/product-price/route.ts`
- `src/app/api/public/price-search/route.ts`

## 已完成

- 移除钢材智能查询页按品类逐个探测 `/api/public/matrix` 的逻辑，避免首屏额外发起多次矩阵请求。
- 保留已发布产品列表作为品类来源，选中某个品类时才请求该品类行情。
- 品类来源只排除项目类产品，保留已发布的管类、型钢类报价品种。
- 首页收藏品种兜底列表改为从产品词典生成，接口加载前不再只显示少数基础品类。
- 将快照型矩阵读取量从 `takeRaw: 200 / takeFinal: 50000` 收紧到 `takeRaw: 80 / takeFinal: 10000`，降低接口处理压力。
- `/api/public/matrix` 的推荐行改为按需计算：只有带定位或显式 `recommend=1` 时才计算到厂推荐。
- 同链路鉴权和规格选项接口改为复用统一 Prisma 单例，减少 Next dev/并发请求下连接池被额外客户端占满的风险。
- 产品中心服务端查询改为只读取卡片渲染需要的字段，降低 `/products` 页面占用连接和序列化的时间。
- `product_price_flat` 补充 `pack`、`weightPerMeter`、`weightPerPiece`、`pieceLengthM` 字段，用于承接管类/型钢展示口径。
- 新增从统一快照行直接重建扁平表的逻辑；基础 6 类仍走 `product_base_price.specJson` 重建，管类/普通型钢走 `pipeSnapshot` / `steelSnapshot` 解析结果重建。
- 管类、型钢后台保存或删除快照后，会异步重建对应品类扁平表；手动 `/api/admin/flat-price/sync` 同步也支持管类/型钢。
- `/api/public/matrix` 取消普通型钢强制跳过扁平表的限制；只要扁平表有数据即走快路径，否则仍回退快照。
- 批量报价和收藏列表的扁平表读取补充透传包装、米重/支重字段，避免后续快路径缺少展示信息。
- 新增 `flatPriceQuery` 公共查询服务，统一 flat 表读取、字段塑形、规格/材质匹配和 snapshot fallback。
- `/api/public/board-price` 改为使用公共查询服务，详情页最佳价优先从 `product_price_flat` 命中。
- `/api/public/product-price` 改为使用公共查询服务，保留旧返回结构和宽松宽度/厚度匹配。
- `/api/public/price-search` 的候选列表改为 flat 优先；没有 flat 数据时仍回退 snapshot，保留多候选 ambiguous 行为。

## 下一步

- 手动执行 DDL 后运行 `npx prisma generate` 并重启服务。
- 对当前已有管类/型钢数据逐个调用 `/api/admin/flat-price/sync`，把快照解析结果写入 `product_price_flat`。
- 发布后用浏览器 Network 抽查 `/prices` 首屏请求数量和管类/型钢类矩阵接口耗时。
- 抽查详情页 `/api/public/board-price`、旧 `/api/public/product-price`、智能查价 `/api/public/price-search`，确认和价格查询页同规格同仓库价格一致。
- 后续如继续提速，再为 `product_price_flat` 增加规范化搜索字段和组合索引，把更多过滤、排序、分页下推到数据库。

```sql
ALTER TABLE product_price_flat
  ADD COLUMN pack VARCHAR(120) NULL AFTER material,
  ADD COLUMN weightPerMeter DOUBLE NULL AFTER unit,
  ADD COLUMN weightPerPiece DOUBLE NULL AFTER weightPerMeter,
  ADD COLUMN pieceLengthM DOUBLE NULL AFTER weightPerPiece;
```

## 风险与禁止项

- 不修改价格公式、税率逻辑、收藏 key 和理论重量公式。
- 手动 DDL 未执行前，新代码读取新增列会依赖数据库字段存在；发布前必须先补列并生成 Prisma Client。
- 如果后续要进一步压缩矩阵读取量，需要抽查管类/型钢类搜索覆盖，避免少量历史来源被截断。
- 仍有一些后台或旧接口单独创建 PrismaClient，本次只处理价格查询链路；若再出现连接池告警，应单独做全站 Prisma 单例收口。
