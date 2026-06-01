# 后台账单发票保存修复

- 状态：`已完成`
- 日期：`2026-06-01`

## 目标

- 修复后台客户账单“登记开票”和供应商账单“登记收票”点击保存后无明显反馈的问题。
- 保存失败时在表单内显示明确错误，避免看起来没有反应。
- 登记后账单明细优先按发票记录表回算已开/已收金额。
- 在展开明细里显示每条发票登记记录，并支持修改、删除。

## 当前结论

- 数据库发票记录表存在，直接插入字段与当前 Prisma schema 一致。
- 问题处理限制在后台账单发票登记链路，不改价格、税额、收藏 key 或核心单据字段。
- 供应商/客户名称级登记记录会按名称汇总统计；每条登记记录可在展开区查看、修改和删除。

## 涉及文件

- `src/components/admin/billing/CustomerInvoiceRecorder.tsx`
- `src/components/admin/billing/SupplierInvoiceRecorder.tsx`
- `src/components/admin/billing/InvoiceRecordList.tsx`
- `src/components/admin/billing/CustomerBillingBoard.tsx`
- `src/components/admin/billing/SupplierBillingBoard.tsx`
- `src/lib/admin-billing.ts`
- `src/app/api/admin/billing/sales-invoices/route.ts`
- `src/app/api/admin/billing/purchase-invoices/route.ts`

## 已完成

- 表单保存增加本地金额校验、网络异常提示和 API 错误提示，保存失败不再静默。
- 表单关闭浏览器原生校验拦截，避免日期输入等原生校验导致 React 提交处理不执行。
- 保存按钮增加最小宽度，避免桌面宽表中挤成竖排影响点击识别。
- 客户合同明细和供应商进货单明细优先读取发票记录表的已开/已收金额。
- 客户/供应商展开区新增发票登记记录表，支持行内修改发票号、金额、日期、备注，并支持删除。
- 发票 API 增加 `PATCH` 和 `DELETE`，按记录 ID、归属账号和状态限制修改/删除范围。
- 登记和修改发票号时增加重复票号提醒；前端先提示，后端按归属账号和发票类型兜底拦截。
- 发票登记记录列表改为随“登记开票/登记收票”按钮展开，平时隐藏，减少与合同/进货单列表混在一起的干扰。

## 下一步

- 手工在后台客户账单、供应商账单各修改/删除一条测试发票，确认汇总刷新。

## 风险与禁止项

- 不修改价格公式、税额逻辑、收藏逻辑和数据库字段名。
- 不自动拆分一张发票到多张合同/进货单；如要做分摊或指定关联单据，需要单独确认业务口径。
- 空发票号不参与去重；当前只对已填写票号做重复提醒。
