# 基础价格类软下架

- 状态：`代码完成，待重启/验收`
- 日期：`2026-06-27`
- 负责人：`Codex`

## 目标

- 基础价格类支持“上架/下架”，避免只能删除价格。
- 下架后前台价格、首页行情、智能报价、规格选项不再读取该基础价。
- 后台仍保留已下架记录，可重新上架。

## 当前结论

- 使用 `product_base_price.is_published` 做软下架字段。
- 下架不删除 `product_base_price` 历史记录，不影响合同、收藏 key、价格公式和税价逻辑。
- 上/下架后需要重建该品类 `product_price_flat` 和当天行情快照。

## 涉及文件

- `prisma/schema.prisma`
- `docs/sql/product-base-price-publish-ddl.sql`
- `src/app/api/admin/base-prices/route.ts`
- `src/components/admin/BasePriceManager.tsx`
- `src/lib/pricing/snapshotReader.ts`
- `src/lib/pricing/basePricePublish.ts`
- `src/app/actions/pricing.ts`
- `src/lib/pricing/priceEngine.server.ts`
- `src/app/api/home/summary/route.ts`
- `src/app/api/home/snapshots/route.ts`
- `src/app/api/public/spec-options/route.ts`
- `src/app/api/public/budget-product-options/route.ts`
- `src/app/api/agent/sales/route.ts`
- `src/lib/homeInitialData.ts`
- `src/lib/calcPrice.ts`

## 已完成

- 已新增 `productbaseprice.isPublished` Prisma 字段和手工 DDL。
- 已确认用户执行 `npx prisma generate` 成功。
- 后台基础价列表新增上架/下架状态和操作按钮。
- 后台基础价 API 支持 PATCH 发布状态，并在状态变化后重建扁平表和行情快照。
- 公开基础价读取链路已过滤 `is_published = 1`。
- 型钢重量下拉保持只读取 `section_weight_row`，不再读取型钢价格快照。
- 基础价保存后的矩阵生成与扁平表/行情同步已拆分；远程数据库临时不可达时，不再把已保存的基础价和已生成的规格矩阵显示成整体失败，而是黄色提示后续手动同步。

## 下一步

- 重启服务，确保新 Prisma Client 和 `is_published` 字段读取生效。
- 手工编辑一个基础价，确认保存成功后如同步失败展示黄色提醒；网络恢复后执行扁平表/行情同步。
- 手工下架一个带钢或镀锌卷基础价，抽查前台价格隐藏、后台仍可重新上架。

## 风险与禁止项

- 不删除基础价历史记录。
- 不修改收藏 key、价格公式和税价逻辑。
- DDL 未执行前，涉及 `is_published` 的新接口会依赖缺失字段，必须先执行 SQL 再发布。
