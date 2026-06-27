# 价格采集、合同账单与重量显示修复

- 状态：`已完成`
- 日期：`2026-06-27`

## 目标

- DQZ 采集源配置列表中，待审核草稿不直接暴露来源名称，审核入库后再标记来源名称。
- 修复新合同完结后，后台供应商账单不显示新供应商的问题。
- 合同链签合同时，签订日期默认当天，避免未手动选择导致空日期。
- 重量计算页中，米数以及管类/型钢类“一吨出多少支”统一保留 2 位小数。

## 当前结论

- DQZ 管类/型钢待审核草稿列表不再显示来源名称；审核保存后的已配置价格表仍显示来源名称。
- 价格表上传页只展示 Excel 上传产生的待审核列表；DQZ 采集源草稿只在对应矩阵页展示。
- 供应商账单补入“关联已确认合同、未取消且有金额”的进货单，避免合同链完结但进货单状态未手动切换时漏供应商。
- 合同签订日期前端默认当天，后端创建/更新也对空签订日期兜底为当前业务日期。
- 重量页吨数反算米数/支数时统一输出 2 位小数。

## 涉及文件

- `src/app/api/admin/pipe-matrix/route.ts`
- `src/app/api/admin/steel-profile/route.ts`
- `src/lib/admin-billing.ts`
- `src/components/favorites/ContractEditor.tsx`
- `src/components/admin/PriceUploadSection.tsx`
- `src/lib/contracts.ts`
- `src/app/(site)/weights/universal/page.tsx`

## 已完成

- 已建立本次四项修复任务文档。
- DQZ 待审核草稿列表 `sourceName` 改为不回传展示名，保留保存后快照来源展示。
- 管类/型钢草稿列表接口补充 `importSource`，价格表上传页据此过滤掉 DQZ 采集草稿，只保留 Excel 上传草稿。
- 供应商账单采购行查询补入已确认合同下的有效进货单。
- 合同签订日期增加前端默认值和后端兜底。
- 重量页换算结果 `formatConversionValue` 改为固定 2 位，并将米数/支数输入步进调整为 `0.01`。
- `npm run type-check` 通过。

## 下一步

- 手工打开 `/admin/prices?tab=pipe`、`/admin/prices?tab=steel`、`/admin/supplier-billing`、合同详情页和 `/weights/universal` 复核实际数据。

## 风险与禁止项

- 不修改收藏/collect key 生成逻辑。
- 不新增或改动理论重量公式，只调整已有结果显示精度。
- 不改 Prisma 模型或数据库字段。
- 供应商账单只修复聚合遗漏，不改付款/税价/发票计算公式。
