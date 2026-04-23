# 严格单合同发货

- 状态：已完成
- 日期：2026-04-18

## 目标

- 阻止多合同来源商品合并生成同一张发货单。
- 让发货流程严格按单合同主链路推进。

## 当前结论

- 发货创建已强制校验单合同来源。
- 多合同来源装车商品会在前后端同时被拦截。

## 涉及文件

- `src/lib/delivery-orders.ts`
- `src/app/(site)/favorites/delivery-orders/create/page.tsx`
- `src/app/(site)/favorites/loading-orders/[id]/page.tsx`

## 已完成

- 服务端创建发货单时校验明细 `sourceContractId` 和来源装车单 `contractOrderId`。
- 发货页和装车详情页都加入多合同拦截，避免错误进入创建流程。
- 老数据不做迁移，仅限制后续新增。

## 下一步

- 无；后续如再涉及发货创建，继续保持单合同约束。

## 风险与禁止项

- 不放宽成多合同发货，除非业务明确改口径。
- 不迁移历史多合同发货单数据。
