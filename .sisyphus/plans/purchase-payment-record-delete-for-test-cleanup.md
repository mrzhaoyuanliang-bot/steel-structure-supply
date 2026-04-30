# 采购付款单测试清理删除入口

- 状态：`已完成`
- 日期：`2026-04-30`

## 目标

- 为开发阶段测试合同清理补齐采购付款单删除入口。
- 让采购链路付款单可先删除，再回到进货单删除流程。

## 当前结论

- 进货单删除规则要求不存在采购付款记录。
- 采购付款单原先只有查看和更新接口，详情页没有处理按钮，导致测试链路清理被卡住。
- 本次补充付款单详情页删除当前付款单，不改应付金额和进货单删除规则。

## 涉及文件

- `src/lib/purchase-payment-records.ts`
- `src/app/api/purchase-payment-records/[id]/route.ts`
- `src/app/(site)/favorites/purchase-payment-records/[id]/page.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/purchase-payment-record-delete-for-test-cleanup.md`

## 已完成

- 新增采购付款单删除服务函数，按当前用户和付款单 ID 删除记录。
- 新增 `DELETE /api/purchase-payment-records/[id]`。
- 采购付款单详情页新增“删除付款单”按钮，删除后返回该进货单的付款单列表。

## 下一步

- 打开测试付款单详情页，删除付款单后回到进货单，将进货单改回草稿并删除。

## 风险与禁止项

- 本入口用于测试链路清理；真实业务付款不建议物理删除，应保留冲销/作废痕迹。
- 不改进货单、合同、利润、价格、收藏和重量逻辑。
