# 厂家明细价目表审核

- 状态：`已完成`
- 日期：`2026-06-09`
- 负责人：`Codex`

## 目标

- 给基础价类厂家 Excel 明细价目表新增独立接入链路。
- 上传后生成待审核批次，不再直接写 `product_base_price.specJson`。
- 审核通过后同步到 `product_price_flat`，与基础价规则生成价格并列存在。
- 上传页左侧统一承载厂家上传价格表草稿，使用单栏卡片列表，并按基础价格类、管类、型钢类排序。

## 当前结论

- 厂家明细价目表上传的是“原始进价”，审核批次参数负责计算最终含税/不含税报价。
- 最小版本复用 `dqzsteel_raw_prices` 和 `import_batch_logs` 保存草稿批次，避免本次新增数据库表。
- 草稿来源使用 `excel_detail_raw`，审核入库后更新为 `excel_detail_applied`。

## 涉及文件

- `src/components/admin/PriceUploadSection.tsx`
- `src/app/api/admin/upload-dispatch/route.ts`
- `src/app/api/admin/detail-price-drafts/route.ts`
- `src/app/admin/price-detail-drafts/[batchId]/page.tsx`
- `src/components/admin/PipeMatrixCard.tsx`
- `src/components/admin/SteelProfileMatrixCard.tsx`
- `src/app/api/admin/pipe-matrix/route.ts`
- `src/app/api/admin/steel-profile/route.ts`
- `.sisyphus/INDEX.md`

## 已完成

- 已确认功能边界：只处理基础价类厂家明细导入，不改基础价规则公式、不改收藏 key。
- 基础价类 Excel 上传改为生成 `excel_detail_raw` 待审核批次，不再写 `product_base_price.specJson`。
- 上传表单已补批次参数：仓库、坐标、进价是否含税、下浮点、要票利润、不要票利润。
- 价格上传页左侧下方改为厂家价格表待审核单栏卡片列表，排序为“基础价格类 -> 管类 -> 型钢类”。
- 新增厂家明细价目审核页，支持行内编辑原始价、实时预览计算含税/不含税价、筛选、勾选、批量改厂家/仓库/进价含税状态、本地删除/恢复、保存草稿、驳回和确认入库。
- 审核入库会用“原始价 + 批次参数”计算最终价，覆盖同品类同来源的 `excel_detail` 扁平报价，并写入 `product_price_flat`。
- 管类/型钢类 Excel 上传也复用同一批次参数；生成草稿后可从上传页卡片点击审核，自动进入现有管类/型钢矩阵页并加载该批次，保存时按原始价 + 参数计算最终报价。
- `npx tsc --noEmit` 与触碰文件 ESLint 通过；本地 HTTP 检查确认上传页、审核页、新 API 可响应。

## 下一步

- 手工上传一份基础价类 Excel，进入审核页确认编辑、保存草稿、确认入库流程。
- 如后续需要更完整审计，再单独设计专用批次/明细表替代复用表。

## 风险与禁止项

- 不写入 `product_base_price.specJson`。
- 不修改价格公式、税率逻辑、收藏 key。
- 使用现有表保存草稿是最小实现；后续如需更强审计能力，可再单独新增专用批次/明细表。
