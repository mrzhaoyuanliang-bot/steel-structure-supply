# 后台交易看板收款状态优化

- 状态：已完成
- 日期：2026-06-12

## 目标

- 让后台交易看板的“进行中订单 / 已收款订单”分组使用真实收款聚合口径。
- 补齐收款状态筛选项，避免未生成结算的合同无法单独筛选。
- 保持结算金额、抹零、合同详情和现有交易链路不被改动。

## 当前结论

- 看板顶部金额来自结算单聚合，当前截图数值与数据库一致。
- “是否归档已收款”应按看板聚合后的 `paymentStatus` 判断，不能依赖流程链路的宽松 `flow.isPaymentSettled`。
- `PENDING_CONFIRMATION` 结算单是否进入后台应收汇总仍属业务口径确认项，本次不直接改。

## 涉及文件

- `src/lib/pipeline-flow.ts`
- `src/app/admin/(auth)/pipeline/page.tsx`
- `.sisyphus/INDEX.md`
- `.sisyphus/plans/admin-pipeline-payment-status-optimization.md`

## 已完成

- 看板进行中订单改为 `paymentStatus !== "PAID"`，已收款归档改为 `paymentStatus === "PAID"`。
- 收款状态筛选补充“未生成结算”。
- 后台页面数据加载失败时的顶部空状态卡片与正常口径保持一致。
- `npm run type-check` 通过；复拉看板数据与截图一致。

## 下一步

- 业务确认 `PENDING_CONFIRMATION` 结算单是否计入后台应收汇总。

## 风险与禁止项

- 不改合同、结算单、收款单的保存逻辑。
- 不改价格、税费、收藏 key、数据库字段和 Prisma model。
- 不擅自调整待确认结算单是否计入应收的业务口径。
