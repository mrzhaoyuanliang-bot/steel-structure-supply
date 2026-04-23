# Admin 合同看板鉴权修复

- 状态：已完成
- 日期：2026-04-18

## 目标

- 修复后台管理员登录后无法查看 `/admin/pipeline` 合同数据的问题。
- 保证后台看板只依赖后台 Cookie 鉴权，不依赖前台用户登录态。

## 当前结论

- Admin 看板与后台合同详情页已统一走 `gxt_admin` Cookie 鉴权。
- 后台可独立查看合同，不再受前台 `token` / `gxt_user` 缺失影响。
- 同轮修复还补齐了留货校验对 `quantityPiece` 的读取，以及库存装车只能单合同混选的约束。

## 涉及文件

- `src/lib/auth/getAdminRequestAuth.ts`
- `src/app/admin/(auth)/pipeline/page.tsx`
- `src/lib/contracts.ts`
- `src/app/admin/(auth)/contracts/[id]/page.tsx`
- `src/components/admin/contracts/AdminContractDetailView.tsx`
- `src/lib/hold-orders.ts`

## 已完成

- 抽出后台请求鉴权 helper，统一读取 `gxt_admin` Cookie。
- 管理员未登录时访问后台看板会重定向到 `/admin/login`。
- 后台看板中的合同跳转改为进入后台只读合同详情页。
- 留货校验补读合同明细 `quantityPiece`，避免按支留货时误判为 0。
- 库存到装车流程收紧为单合同口径，阻止跨合同混选。

## 下一步

- 无，后续只在后台鉴权链路变化时再回看此文档。

## 风险与禁止项

- 不改合同数据结构、不改收藏键、不改价格和税务逻辑。
- 若后续调整后台登录体系，优先复用现有 admin 鉴权入口，不要重新耦合前台登录态。
