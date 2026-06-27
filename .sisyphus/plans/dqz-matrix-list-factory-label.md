# DQZ 矩阵列表厂家标识

- 状态：`已完成`
- 日期：`2026-06-27`
- 负责人：`可选`

## 目标

- DQZ 采集回来的待审核草稿，在管类/型钢矩阵列表中明确显示厂家名。
- 同时保留采集源名称，避免“采集源”和“厂家”混在一起看不清。

## 当前结论

- 列表接口已有 `factory` 字段，代表草稿将要入库的厂家名。
- 草稿列表此前没有透传 `rawJson.sourceName/sourceConfigName`，前端只能看到一个蓝色标签，容易误解。

## 涉及文件

- `src/app/api/admin/pipe-matrix/route.ts`
- `src/app/api/admin/steel-profile/route.ts`
- `src/components/admin/PipeMatrixList.tsx`
- `src/components/admin/SteelMatrixList.tsx`

## 已完成

- 已建立本次功能文档。
- 管类矩阵列表接口透传 DQZ 草稿采集源名。
- 型钢矩阵列表接口透传 DQZ 草稿采集源名。
- 管类/型钢列表卡片将厂家标签显示为“厂家：xxx”，采集源显示为“采集：xxx”。

## 下一步

- 手工打开 `/admin/prices?tab=pipe` 和型钢矩阵页，确认 DQZ 草稿显示“厂家：宝升/宝生”等厂家名。

## 风险与禁止项

- 不改 DQZ 采集、审核保存、价格计算和上下架逻辑。
- 不改数据库结构。
