# 结算单详情平面卡片样式收敛

- 状态：已完成
- 日期：2026-05-02

## 目标

- 将结算单详情页整页卡片层级与合同详情页对齐。
- 覆盖基础信息、结算明细表、费用区、摘要区和手机端操作区。
- 保留结算业务流程、金额计算、收款入口和 PDF 导出逻辑不变。

## 当前结论

- 本次只处理 `/favorites/settlement-orders/[id]` 详情页和 `SettlementOrderEditor` 的普通内容阴影。
- 手机底部固定操作栏属于浮层操作区，继续保留原有阴影。

## 涉及文件

- `src/app/(site)/favorites/settlement-orders/[id]/page.tsx`
- `src/components/favorites/SettlementOrderEditor.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/settlement-order-detail-flat-card-style.md`

## 已完成

- 移除了结算单详情页加载/空状态的普通卡片阴影。
- 移除了 `SettlementOrderEditor` 中顶部信息栏、发货校验、结算单主体、基础信息格、结算明细表、费用区、结算摘要和手机端结算操作卡的普通阴影。
- 移除了手机端结算明细行的轻量自定义阴影。
- 手机底部固定操作栏继续保留浮层阴影，用于区分底部操作区。

## 下一步

- 手机端复核结算单详情整页，重点检查基础信息、明细表、费用区和摘要区层级是否一致。

## 风险与禁止项

- 不修改结算金额、费用、收款、反结算、归档、PDF 导出等业务逻辑。
- 不修改税票口径、重量、价格和发货校验规则。
