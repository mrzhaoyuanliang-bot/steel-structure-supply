# 发货司机信息自动带出

- 状态：`已完成`
- 日期：`2026-06-27`

## 目标

- 发货节点填写车牌时，自动带出司机姓名和司机电话。
- 填写司机姓名或司机电话时，也能反向带出车牌号及其他司机信息。
- 创建发货单和编辑发货单保持一致体验。

## 当前结论

- 发货单已有 `truckPlate`、`driverName`、`driverPhone` 字段。
- 不新增数据库字段，直接复用历史发货单中的车号、司机姓名、司机电话作为自动带出来源。
- transport profile 接口支持车号、司机电话、司机姓名三种精确匹配。

## 涉及文件

- `src/lib/delivery-orders.ts`
- `src/app/api/delivery-orders/transport-profile/route.ts`
- `src/components/favorites/DeliveryOrderEditor.tsx`
- `src/app/(site)/favorites/delivery-orders/create/page.tsx`

## 已完成

- 已建立本次功能文档。
- 发货单编辑区支持填车号、司机电话、司机姓名时互相补齐空缺司机信息。
- 发货单创建页接入相同的历史司机信息带出逻辑。

## 下一步

- 手工在发货单创建页和详情页各输入车号/姓名/电话验证回填。

## 风险与禁止项

- 不改发货单数据库字段和 Prisma 模型。
- 不改合同、收藏、价格、重量公式等无关逻辑。
- 不改变发货单必填校验，只补齐历史司机信息回填。
