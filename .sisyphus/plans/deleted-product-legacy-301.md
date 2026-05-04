# 已删除产品旧链接 301

- 状态：`已完成`
- 日期：`2026-05-04`
- 负责人：`Codex`

## 目标

- 解决 Google 已收录旧产品详情页点击后 404 的问题。
- 对旧单产品 slug 自动承接到当前产品族规格 SEO 页。
- 能覆盖同类旧产品链接，减少逐条手写 301 的维护成本。

## 当前结论

- 当前分支为 `feature/inventory-v2`，可修改代码。
- 示例旧链接 `/products/q235-hot-rolled-steel-strip-196x2-5` 对应热轧带钢 `196*2.5`。
- 数据库仍有热轧带钢产品族，且报价快照能生成 `196x2-5` 规格承接页。
- 已硬删除的产品如果没有删除日志或旧 redirect 记录，不能仅靠当前数据库完整反查；可用 Google 收录、站点地图历史、访问日志或备份补充发现。

## 涉及文件

- `src/lib/seo/productLegacyRedirect.ts`
- `src/app/(site)/products/[slug]/page.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/deleted-product-legacy-301.md`

## 已完成

- 新增旧产品 slug 识别逻辑，产品查不到时按产品类型和规格生成 301 目标。
- 优先跳转到当前产品族规格 SEO 页；规格页不存在时兜底跳转产品族页。
- `q235-hot-rolled-steel-strip-196x2-5` 解析目标为 `/products/q235-hot-rolled-steel-strip-355x2-5/196x2-5`。
- 扩展旧 slug 产品类型覆盖：带钢、板卷、方矩管、圆管、螺旋管、H/C/Z/工/槽/角钢、扁钢、圆钢。
- TypeScript 类型检查已通过。

## 下一步

- 发布或重启 Next 服务后，抽查生产旧链接是否永久跳转。

## 风险与禁止项

- 不修改收藏 key、收藏 UX、价格公式、税价逻辑。
- 不新增数据库字段；无需 Prisma migration。
- 已删除产品无法从当前 `product` 表完整还原，只能从外部收录或历史备份补充。
- 本地已有 Next dev 实例占用 `.next/dev/lock`，本次未擅自停止该进程。
