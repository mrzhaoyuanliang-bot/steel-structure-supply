# 供应商收票显示与进货单手机编辑修复

- 状态：已完成
- 日期：2026-06-29

## 目标

- 修复后台供应商账单登记收票后记录区不显示/不保持展开的问题。
- 修复进货单详情手机端编辑态无法修改规格型号的问题。

## 当前结论

- 供应商账单前端把“登记收票”表单开关和“收票登记记录”显示绑定在一起，保存后关闭表单会同步隐藏记录区。
- 供应商账单按供应商名称聚合，跨账号同名供应商存在记录归属混淆风险，需要按账号和供应商共同分组。
- 进货单桌面端编辑态已有规格输入，手机端卡片编辑态缺少规格输入。

## 涉及文件

- `src/components/admin/billing/SupplierBillingBoard.tsx`
- `src/components/admin/billing/SupplierInvoiceRecorder.tsx`
- `src/lib/admin-billing.ts`
- `src/app/(site)/favorites/purchase-orders/[id]/page.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/supplier-invoice-and-mobile-purchase-edit-fix.md`

## 已完成

- 供应商账单按账号和供应商名称共同分组，避免同名供应商跨账号混淆发票记录。
- 登记收票保存成功后关闭录入表单，但保持收票登记记录区展开，刷新后能看到新记录。
- 供应商账单登记时间/更新时间按数据库原始时间显示，避免 MySQL `DATETIME` 被二次加 8 小时。
- 进货单手机端编辑态新增“规格型号”输入，和桌面端一样保存到明细 `spec` 字段。
- 已运行 `npm run type-check`，TypeScript 检查通过。

## 下一步

- 发布后手工复核供应商账单新登记收票是否立即显示。
- 手机端打开对应进货单，把规格从错误值改回正确值并保存。

## 风险与禁止项

- 不改采购付款、税价、价格公式、收藏 key 或数据库字段。
- 不新增重量公式，不触碰统一重量模块外的重量计算口径。
