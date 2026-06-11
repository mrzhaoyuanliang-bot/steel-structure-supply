# 后台产品管理页修复

- 状态：`已完成，待线上手工验收`
- 日期：`2026-06-11`

## 目标

- 修复后台产品编辑时 `category` / `productType` 口径可能错乱的问题。
- 修复移动端产品列表统计入口和刷新图标问题。
- 收敛后台产品动态接口的 Prisma Client 使用方式。

## 当前结论

- 新建产品会按产品名称匹配产品词典写入中文 `category` 和 code 型 `productType`。
- 编辑产品必须保持同一口径：产品名称变更时同步更新 `category` 和 `productType`，产品名称不变时保留已有 `productType`。
- 本次不改价格公式、收藏 key、规格解析公式和数据库字段。

## 涉及文件

- `src/app/admin/(auth)/products/page.tsx`
- `src/app/admin/(auth)/products/_components/ProductCard.tsx`
- `src/app/api/admin/products/[slug]/route.ts`
- `.sisyphus/INDEX.md`

## 已完成

- 编辑回填优先使用 `productType`，避免把中文 `category` 当作产品 code 再提交。
- 编辑保存接口改为统一 Prisma 单例，减少后台产品编辑链路的额外连接风险。
- 编辑保存时按产品词典稳定写入中文 `category` 和 code 型 `productType`，产品名称变更时同步更新两者。
- 移动端产品列表“统计”入口已跳转到 `/admin/products/stats/[id]`。
- 移动端刷新图标改为 lucide `RefreshCw`，避免异常 SVG path。
- 桌面端搜索提示统一为中文“材质”。

## 下一步

- 线上手工打开 `/admin/products`，抽查编辑保存、矩阵入口、移动端统计入口。
- 如继续优化 UI，再单独压缩表单/列表密度和按钮层级。

## 风险与禁止项

- 不重命名产品表字段或 Prisma 模型。
- 不修改价格矩阵、收藏 key、理论重量、税率或定价公式。
- `productType` 关系到前台价格和矩阵入口，编辑保存必须按产品词典稳定写入。
