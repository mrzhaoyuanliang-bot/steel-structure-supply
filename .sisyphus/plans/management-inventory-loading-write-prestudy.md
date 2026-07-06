# 经营系统库存装车写入预研

- 状态：已完成，T4/T5 承接中
- 日期：2026-07-01
- 负责人：子线程 B

## 目标

- 盘点网站现有库存、装车写入能力、只读接口和流程链状态口径。
- 输出经营系统库存、装车命令设计和风险清单。
- 当前阶段只补只读对账缺口，不落库存扣减/回补、装车删除回补等写入接口。

## 当前结论

- 现有库存写入能力集中在 `src/lib/inventory.ts`，经营系统后续必须复用这些函数：`createInventoryFromHoldOrder`、`updateInventory`、`deleteInventory`、`convertInventory`、`revertInventoryConversion`。
- 现有装车写入能力集中在 `src/lib/loading-orders.ts`，经营系统后续必须复用这些函数：`createOrGetLoadingOrderFromContract`、`createOrGetLoadingOrderFromHoldOrder`、`createLoadingOrderFromInventoryIds`、`updateLoadingOrder`、`deleteLoadingOrder`。
- 库存来源装车已有 `FOR UPDATE` 库存锁、创建扣减、编辑差额扣减/回补、删除回补；这部分属于高风险串行区，必须等留货写入命令验收后再接经营系统写入。
- 第一批经营系统只读接口基本覆盖库存/装车页面需要的字段；本次只补对账脚本的库存详情和装车详情比对，不改只读 API 字段。
- T4 库存第一批已补库存命令层：幂等 `operationId`、写入权 `MANAGEMENT` 校验、`expectedVersion` 冲突保护、命令审计和统一错误码均沿用合同链命令标准。

## 涉及文件

- `src/lib/inventory.ts`
- `src/lib/loading-orders.ts`
- `src/lib/hold-orders.ts`
- `src/lib/pipeline-flow.ts`
- `src/lib/internal-management-api/main-chain.ts`
- `src/lib/internal-management-api/inventory-commands.ts`
- `src/lib/internal-management-api/inventory-command-route.ts`
- `src/app/api/inventory/*`
- `src/app/api/loading-orders/*`
- `src/app/api/internal/management/v1/inventory-commands/*`
- `src/app/api/internal/management/v1/contracts/[contractId]/inventory/route.ts`
- `src/app/api/internal/management/v1/contracts/[contractId]/loading-orders/route.ts`
- `src/app/api/internal/management/v1/inventory/[id]/route.ts`
- `src/app/api/internal/management/v1/loading-orders/[id]/route.ts`
- `scripts/tests/management-chain-readonly-reconcile.ts`

## 现有能力盘点

### 库存

- 列表/详情：`listInventories`、`listInventoriesByContractId`、`getInventoryById`，详情已带 `holdFactoryName`、`supplierNameSnapshot`、`purchaseOrderId`、`conversionsFrom`、`conversionsTo`、`loadingOrders`。
- 留货入库：`createInventoryFromHoldOrder` 按留货明细创建库存；同合同、同 key、同商品、同单位、同原规格/当前规格/厚度可合并库存；同一留货明细重复入库会复用已有库存。
- 编辑库存：`updateInventory` 只允许改 `currentSpec` 和 `quantity`，并同步 `available_quantity`、`weight`、`piece_count`。
- 撤销入库：`deleteInventory` 在删除前检查规格转换、装车明细、进货单/进货明细；任一存在即拒绝。
- 规格转换：`convertInventory` 扣减源库存，按目标规格创建或合并目标库存，写 `inventory_conversions`。
- 撤销转换：`revertInventoryConversion` 要求目标库存未装车、未进货、未继续转换，且目标可用数量足够；回补源库存并删除或扣减目标库存。

### 装车

- 列表/详情：`listLoadingOrdersByUser`、`getLoadingOrderDetailById`，列表已带 `isDelivered`、`deliveryOrderId`，详情已带来源库存、来源合同、来源供应商、留货占用数量、实际重量和已生成进货单 ID。
- 从合同生成：`createOrGetLoadingOrderFromContract` 要求合同已确认且锁价；不绑定库存，不扣减库存。
- 从留货生成：`createOrGetLoadingOrderFromHoldOrder` 复用留货明细；不绑定库存，不扣减库存。
- 从库存生成：`createLoadingOrderFromInventoryIds` 要求库存存在且可用数量大于 0，禁止跨合同混装；创建时锁库存并按装车数量扣减。
- 编辑装车：`updateLoadingOrder` 更新公司、提货人、车牌、备注和明细数量/件支/实际重量；有来源库存时按新旧差额扣减或回补；超过留货占用时抛 `NEED_SUPPLEMENT_HOLD`。
- 删除装车：`deleteLoadingOrder` 先按来源库存回补，再删除装车单；若已生成发货单，由外键/关联限制回滚并转换为“已生成发货单，请先处理相关发货单后再撤销装车”。

### 页面/API/状态

- 网站库存 API：`GET /api/inventory`、`GET/PATCH/DELETE/POST?action=revert-conversion /api/inventory/[id]`、`POST /api/inventory/convert`、`POST /api/hold-orders/[id]/create-inventory`。
- 网站装车 API：`GET /api/loading-orders`、`POST /api/loading-orders/from-contract/[contractId]`、`POST /api/loading-orders/from-hold-order/[holdOrderId]`、`POST /api/loading-orders/from-inventory`、`GET/PATCH/DELETE /api/loading-orders/[id]`。
- 经营系统只读 API：合同维度库存/装车列表、库存详情、装车详情、合同流程 `flow` 已存在。
- 状态点亮：`src/lib/pipeline-flow.ts` 主链顺序固定为 `contract -> hold -> inventory -> loading`；实际链路按是否存在 hold/inventory/loading 点亮，库存节点跳库存列表，装车节点跳装车详情。

## 库存写入命令设计

统一前置要求：

- 只允许 `identity.dataScope=self` 且当前映射账号写入。
- 校验 `ContractWriteControl.writeOwner === MANAGEMENT`；`WEBSITE/FROZEN` 一律拒绝。
- 每个命令必须有 `operationId` 幂等键、`expectedVersion` 写入权版本和可选 `reason`。
- 命令路由只做鉴权、参数校验、幂等、审计和调用现有库函数，不重写库存算法。

T4 实际命令契约：

- `POST /api/internal/management/v1/inventory-commands/create-from-hold`
  - 入参：`operationId`、`expectedVersion`、`holdOrderId`、`reason?`
  - 复用：`createInventoryFromHoldOrder`
  - 验收：作废留货拒绝；重复留货入库复用/合并；补差留货同规格合并；返回 `inventoryIds`。
- `POST /api/internal/management/v1/inventory-commands/update`
  - 入参：`operationId`、`expectedVersion`、`inventoryId`、`currentSpec?`、`quantity?`、`reason?`
  - 复用：`updateInventory`
  - 说明：本批沿用账号级写入权版本 `expectedVersion`，不新增库存表字段。
- `POST /api/internal/management/v1/inventory-commands/delete`
  - 入参：`operationId`、`expectedVersion`、`inventoryId`、`reason?`
  - 复用：`deleteInventory`
  - 验收：已转换、已装车、已生成进货单均拒绝；无依赖时删除后流程库存节点回退。
- `POST /api/internal/management/v1/inventory-commands/convert`
  - 入参：`operationId`、`expectedVersion`、`inventoryId`、`targetSpec`、`convertQuantity`、`lossQuantity?`、`reason?`
  - 复用：`convertInventory`
  - 验收：目标规格不能为空，转换数量不能超过当前库存，损耗后数量必须大于 0，目标同规格库存合并。
- `POST /api/internal/management/v1/inventory-commands/revert-conversion`
  - 入参：`operationId`、`expectedVersion`、`inventoryId`、`conversionId`、`reason?`
  - 复用：`revertInventoryConversion`
  - 验收：目标库存已装车/已进货/继续转换时拒绝；目标数量不足拒绝；成功后源库存回补、目标库存扣减或删除。

T4 仍不能开放的库存场景：

- 不能在 `WEBSITE` 或 `FROZEN` 写入所有者下开放。
- 不能绕过网站现有限制删除已转换、已装车或已生成进货单的库存。
- 已部分装车库存的编辑仍需人工重点验收；现有网站函数会同步 `quantity` 与 `available_quantity`。
- 不能开放装车、发货、结算、收付款、发票、利润写入。

## 装车写入命令设计

统一前置要求：

- 同库存命令，必须校验写入权、幂等、审计和版本/更新时间冲突。
- 从库存生成、编辑来源库存数量、删除回补属于串行高风险区，必须在库存命令验收后执行。
- 经营系统命令默认优先从库存生成；从合同/留货直生成不扣减库存，若未来保留为旁路能力，必须在页面和验收中明确“未入库直装”。

建议命名：

- `POST /api/internal/management/v1/loading-order-commands/create-from-contract`
  - 复用：`createOrGetLoadingOrderFromContract`
  - 验收：未确认/未锁价合同拒绝；重复请求返回已有合同直装装车单；不扣减库存。
- `POST /api/internal/management/v1/loading-order-commands/create-from-hold-order`
  - 复用：`createOrGetLoadingOrderFromHoldOrder`
  - 验收：留货不存在拒绝；重复请求返回已有留货装车单；不扣减库存。
- `POST /api/internal/management/v1/loading-order-commands/create-from-inventory`
  - 入参：`operationId`、`inventoryIds`、`reason?`
  - 复用：`createLoadingOrderFromInventoryIds`
  - 验收：无库存拒绝、无可装数量拒绝、跨合同库存拒绝、创建后库存可用数量正确扣减。
- `POST /api/internal/management/v1/loading-order-commands/update`
  - 入参：`operationId`、`loadingOrderId`、`expectedUpdatedAt`、`companyName?`、`pickupPerson?`、`truckPlate?`、`remark?`、`items?`
  - 复用：`updateLoadingOrder`
  - 验收：来源库存明细按差额扣减/回补；超留货占用返回 `NEED_SUPPLEMENT_HOLD`；实际重量 `lineWeightTon` 按现有口径保存。
- `POST /api/internal/management/v1/loading-order-commands/delete`
  - 入参：`operationId`、`loadingOrderId`、`expectedUpdatedAt`、`reason`
  - 复用：`deleteLoadingOrder`
  - 验收：库存来源装车删除后库存回补；已生成发货单拒绝；已生成进货单的装车删除是否应提前拒绝需人工确认。

阻塞点：

- 现有删除限制明确覆盖“已发货禁止删除”，但对“装车已生成进货单”的删除限制主要体现在装车明细 `generatedPurchaseOrderId` 展示和后续采购链关系，删除前是否必须先拒绝需要总线程确认。
- `updateLoadingOrder` 允许修改有来源库存的数量并自动调库存；经营系统页面必须把旧值、新值、库存可用量和补差留货提示显示清楚。
- 从合同/留货生成装车不扣减库存，若库存链迁移后仍开放，会绕过库存可用量控制；建议 MANAGEMENT 阶段默认只开放库存来源装车。

## 只读字段与对账

- 经营系统库存列表字段可支撑列表和流程节点；库存详情字段已覆盖转换记录、关联装车单、发货状态和进货单引用。
- 经营系统装车列表字段可支撑列表删除限制；装车详情字段已覆盖来源库存、留货占用、来源供应商、实际重量、已生成进货单 ID。
- 本次补充 `scripts/tests/management-chain-readonly-reconcile.ts`，新增 `mainChain.inventoryDetails` 和 `mainChain.loadingOrderDetails` 对账，仍不触碰写入。

## 已完成

- 完成库存、装车现有函数/API/页面限制/流程状态盘点。
- 完成库存写入命令设计和阻塞点清单。
- 完成装车写入命令设计和阻塞点清单。
- 补充库存详情、装车详情只读对账脚本。
- T4 已实现库存第一批命令 API 和隔离库 rehearsal 脚本；总线程复跑 `type-check`、`sisyphus:check`、`test:inventory-commands`、`test:hold-order-commands` 和合同 `33` 只读对账均已通过。
- T4 生产灰度已通过：合同 `33` 的留货单 `#63` 入库生成库存 `#75`，写入权回退到 `WEBSITE/version 20`，灰度后对账 `match=17`、`mismatch=0`、`pending=2`。
- T5 装车命令 API 已合入主工作区并复验通过，范围仅库存来源装车、编辑、删除回补库存；合同/留货直装未开放。

## 下一步

- T5 下一步执行合同 `33`、库存 `#75` 最小装车生产灰度，执行前后均需对账并回退写入权。
- 总线程仍需确认 MANAGEMENT 阶段是否允许保留合同/留货直装；默认建议不开放，避免绕过库存可用量控制。
- 人工验收覆盖库存合并、撤销限制、转换回滚、库存扣减/回补、已发货装车拒删、超留货补差提示。

## 风险与禁止项

- 不改收藏 key、不改重量公式、不改价格/税务/利润口径、不改合同链节点顺序。
- 不在经营系统 API 内重写库存扣减/回补算法，只能调用 `src/lib/inventory.ts` 和 `src/lib/loading-orders.ts`。
- 库存扣减/回补、装车删除回补、装车转进货必须串行，不能与留货写入未验收状态并行开放。
- 公共库函数如果需要补限制，必须先说明影响范围和验证方式，再改。
