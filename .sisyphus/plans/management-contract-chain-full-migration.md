# 经营系统合同全链路迁移

- 状态：多线程开发中
- 日期：2026-07-02
- 负责人：总线程 Codex

## 目标

- 将网站现有合同链每个节点逐步迁移到钢信通经营管理系统。
- 迁移完成后，经营系统必须具备现有网站合同链的完整业务能力。
- 迁移期间保留网站现有链路可读、可回退，不允许出现双写、错账、断链或节点状态误判。
- 本窗口作为总线程，负责任务拆分、分发、进度汇总、代码验收和业务验收清单。

## 当前结论

- 合同创建、保存草稿、确认合同的经营系统写入能力已经完成并通过生产灰度验收。
- 后续迁移范围不是单一合同页，而是完整合同链：合同、留货、库存、装车、发货、结算、收款、开票、进货、应付、付款、收票、利润和链路看板。
- 迁移必须按节点能力拆包推进，每个包先做只读接口和页面承接，再做命令写入和切换验收。
- 写入权继续沿用 `WEBSITE -> FROZEN -> MANAGEMENT` 与 `MANAGEMENT -> FROZEN -> WEBSITE` 的受控切换模型。
- 任何节点未完成前，不下线网站原功能；经营系统未覆盖的动作继续回跳网站或保持只读。
- T4 库存第一批仅实现经营系统命令 API：留货入库、库存编辑/删除、规格转换/撤销转换；装车、发货、结算、收付款、发票和利润写入不在本批开放。

## 涉及文件

- `src/lib/contracts.ts`
- `src/lib/pipeline-flow.ts`
- `src/lib/hold-orders.ts`
- `src/lib/inventory.ts`
- `src/lib/internal-management-api/inventory-commands.ts`
- `src/lib/internal-management-api/inventory-command-route.ts`
- `src/app/api/internal/management/v1/inventory-commands/*`
- `scripts/tests/inventory-command-rehearsal.ts`
- `src/lib/loading-orders.ts`
- `src/lib/delivery-orders.ts`
- `src/lib/settlement-orders.ts`
- `src/lib/purchase-orders.ts`
- `src/lib/admin-billing.ts`
- `src/app/(site)/favorites/`
- `src/app/admin/(auth)/pipeline/`
- `src/app/admin/(auth)/customer-billing/`
- `src/app/admin/(auth)/supplier-billing/`
- `src/app/api/internal/management/v1/`

## 开放任务清单

| 编号 | 任务包               | 范围                                           | 状态                     | 负责人                | 验收口径                                                |
| ---- | -------------------- | ---------------------------------------------- | ------------------------ | --------------------- | ------------------------------------------------------- |
| M0   | 总控基线与迁移地图   | 现有节点、入口、状态、金额、单据关系全量盘点   | 已完成                   | 总线程                | 已形成节点矩阵，明确每个节点读写边界和回退路径          |
| M1   | 合同写入能力开放     | 合同创建、保存草稿、确认、版本冲突、幂等、切换 | 已完成                   | 总线程                | 生产灰度账号已完整通过 `WEBSITE/FROZEN/MANAGEMENT` 验收 |
| M2   | 主链承接             | 合同详情、留货、库存、装车节点和状态点亮       | 只读承接完成，待写入命令 | 子线程 B + 总线程验收 | 合同到装车链路状态、入口、撤销/删除限制与网站一致       |
| M3   | 销售链承接           | 发货、结算、收款、应开发票                     | 只读承接完成，待写入命令 | 子线程 A + 总线程验收 | 发货到收款/开票金额、状态和单据跳转与网站一致           |
| M4   | 采购链承接           | 进货单、应付货款、付款、应收发票               | 待开始                   | 子线程 B + 总线程验收 | 装车转进货、应付、付款、收票聚合与网站一致              |
| M5   | 财务账单与利润承接   | 客户账单、供应商账单、利润节点、经营看板       | 对账脚本完成，待页面承接 | 子线程 C + 总线程验收 | 应收/实收/应付/已付/利润/发票聚合与网站一致             |
| M6   | 经营系统页面与交互   | 列表、详情、下一步入口、移动端/桌面端操作      | 待开始                   | 前端实现线程          | 用户能在经营系统完成全链路操作，无需回网站              |
| M7   | 切换、回退与灰度扩大 | 单账号、多账号、全量切换、异常回退             | 待开始                   | 总线程                | 任一节点失败可回退网站维护，生产数据不丢不乱            |
| M8   | 最终下线与只读化     | 网站经营功能只读、跳转、归档和入口收口         | 待开始                   | 总线程                | 经营系统完整可用后，网站不再承担经营写入                |

## 第一版迁移矩阵

| 链路   | 节点       | 现有能力                                            | 经营系统缺口                | 开发策略                           | 核心验收                                   |
| ------ | ---------- | --------------------------------------------------- | --------------------------- | ---------------------------------- | ------------------------------------------ |
| 主链   | 合同       | 创建草稿、保存、确认、删除、完结、撤销完结          | 完结/撤销完结尚未迁移       | 已完成创建/保存/确认，完结能力后置 | 写入权切换、幂等、版本冲突、确认后链路点亮 |
| 主链   | 留货       | 合同生成、补差、编辑、作废、删除、防重复留货        | 缺经营系统留货命令和页面    | 先只读 DTO，再接创建/编辑/作废命令 | 超合同剩余量拒绝，作废后不能建库存         |
| 主链   | 库存       | 留货入库、合并库存、编辑、撤销入库、规格转换        | 缺经营系统库存命令和页面    | 库存命令必须串行实施               | 同合同同规格合并，已装车/进货时撤销受限    |
| 主链   | 装车       | 合同/留货/库存生成，编辑数量/实际重量，删除回补库存 | 缺经营系统装车命令和页面    | 等库存规则稳定后实施               | 扣减/回补库存正确，已发货装车不能删除      |
| 销售链 | 发货       | 合同直发、装车转发货、司机/车牌/收货信息、编辑/作废 | 缺经营系统发货命令和页面    | 可与采购只读并行                   | 单合同发货，运输信息自动带出，发货明细一致 |
| 销售链 | 结算       | 发货生成、草稿、确认、抹零、预收抵扣、反结算、删除  | 缺经营系统结算命令和页面    | 发货后接入，保留金额口径           | 结算重量、合同单价、抹零、预收抵扣一致     |
| 销售链 | 收款       | 合同预收、结算收款、编辑、删除、冲销                | 缺经营系统销售收款命令      | 可与采购付款分包，但共享状态口径   | `UNPAID/PARTIAL/PAID` 状态回算一致         |
| 销售链 | 应开发票   | 客户账单登记、编辑、删除、重复票号校验              | 缺经营系统开票命令          | 只包装现有记录表，不改绑定规则     | `ISSUED` 汇总刷新，重复发票号拒绝          |
| 采购链 | 进货单     | 库存/装车生成、编辑、确认、删除、导入库存           | 缺经营系统进货命令和页面    | 库存扣减稳定后实施                 | 同供应商同合同、防重复生成、非草稿不可删   |
| 采购链 | 应付货款   | 进货金额 + 采购费用 + 尾差/短结                     | 缺经营系统应付费用命令      | 与付款共享汇总函数                 | 应付、已付、未付、尾差与网站一致           |
| 采购链 | 付款       | 创建、编辑、删除，`POSTED` 才计入已付               | 缺经营系统采购付款命令      | 可与销售收款并行，但不能重算口径   | 非 `POSTED` 不计已付，删除/冲销后汇总回退  |
| 采购链 | 应收发票   | 供应商账单登记收票，含税/需票采购才计入             | 缺经营系统收票命令          | 付款后接入                         | 含税已付进入应收发票，不含税不进入         |
| 财务   | 客户账单   | 客户维度应收、已收、未收、发票、利润                | 页面承接和开票命令未迁移    | 只读页面可先并行                   | 只统计 `SETTLED` 结算单                    |
| 财务   | 供应商账单 | 账号 + 供应商维度应付、已付、未付、收票             | 页面承接和收票命令未迁移    | 只读页面可先并行                   | 只统计有效进货单，跨账号不串账             |
| 财务   | 利润       | 销售结算 - 采购应付 - 利润费用                      | 缺经营系统利润费用编辑      | 最后接入，严禁改公式               | 网站利润页、账单、看板、经营系统四处一致   |
| 看板   | 流程链路   | 节点状态、当前节点、入口、跳转、金额摘要            | 跳转仍偏网站 `/favorites/*` | 页面可先骨架，入口最后切换         | 节点顺序、点亮、金额、跳转与网站一致       |

## 多线程分工

- 总线程：维护本计划、冻结保护边界、分发任务、合并结果、执行最终验收。
- 子线程 A：盘点并实施销售链节点，范围为合同、发货、结算、收款、应开发票和销售链看板。
- 子线程 B：盘点并实施主链/采购库存节点，范围为留货、库存、装车、进货、应付、付款、应收发票。
- 子线程 C：盘点并实施财务聚合，范围为客户账单、供应商账单、利润结果和后台经营看板。
- 前端实现线程：在经营系统内承接页面和交互，但必须等对应节点的业务命令与接口边界明确后再开发。
- 验收对账线程：独立比对网站与经营系统同一合同的节点状态、金额、重量、发票、利润和记录数。

## 并行开发策略

- 可以并行：经营系统只读页面、只读 DTO/API、流程看板页面骨架、客户/供应商账单展示、对账脚本。
- 必须串行：库存扣减/回补、装车转进货、进货确认、付款汇总、收票聚合、利润公式引用。
- 第一批建议并行启动 4 条线：主链只读承接、销售链只读承接、财务账单页面承接、对账验收脚本。
- 第二批写入命令按顺序推进：留货 -> 库存 -> 装车 -> 发货 -> 结算 -> 收款/付款 -> 发票/收票 -> 利润费用。
- 每个写入命令必须复用现有库函数或抽取共享服务，不允许在经营系统 API 中重新实现金额、重量、税务或状态算法。

## 当前执行线程

| 线程     | 范围              | 状态                                   | 总线程验收口径                                                                                        |
| -------- | ----------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 子线程 A | 留货写入命令      | 创建灰度通过，编辑/作废/删除待页面承接 | 创建/编辑/作废/删除留货必须复用网站现有规则，覆盖写入权、幂等、版本冲突和超量拒绝                     |
| 子线程 B | 库存/装车写入预研 | 已完成预研，等待留货验收后串行实施     | 已输出扣减/回补/删除限制方案，并只补库存/装车详情只读对账                                             |
| 子线程 C | 经营系统页面承接  | T1 验收通过                            | 合同链 13 个节点已在经营系统合同详情页承接为可点击只读详情；无数据节点保持禁用/待生成，不新增写入按钮 |
| 子线程 D | 独立验收与对账    | 总线程验收通过                         | 对账脚本、灰度清单和回退标准可作为后续生产灰度验收基线                                                |

## 顺序执行任务清单

| 顺序 | 任务                           | 范围                                                                                                                         | 负责人                | 状态                             | 验收口径                                                                        |
| ---- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------- | ------------------------------------------------------------------------------- |
| T1   | 合同链节点可点击与只读详情承接 | 经营系统合同详情页链路卡片；合同、留货、库存、装车、发货、结算、收款、开票、进货、应付、付款、收票、利润的只读跳转或详情抽屉 | 子线程 C              | 验收通过                         | 每个有数据节点可点开查看；无数据节点明确禁用；不新增写入按钮；桌面/移动端不遮挡 |
| T2   | 留货创建生产灰度               | `FROZEN -> MANAGEMENT` 切换、经营系统创建一笔最小留货、对账、幂等、超量、版本冲突、回退                                      | 总线程 + D 清单       | 验收通过                         | 灰度账号全过程 `mismatch=0`，失败能回退 `WEBSITE`                               |
| T3   | 留货编辑/作废/删除经营系统入口 | 留货详情页编辑、作废、删除；继续复用网站命令 API                                                                             | 子线程 C + 总线程验收 | 代码验收通过，破坏性生产灰度暂缓 | 版本冲突、下游限制、作废后禁止入库、删除限制与网站一致                          |
| T4   | 库存写入第一批                 | 留货入库、库存编辑/删除、规格转换/撤销转换                                                                                   | 子线程 B + 总线程验收 | 生产灰度通过                     | 库存 `#75` 已点亮，对账 `mismatch=0`                                            |
| T5   | 装车写入第一批                 | 库存来源装车、装车编辑、删除回补库存；合同/留货直装暂不开放                                                                  | 子线程 G              | 可分配                           | 装车扣减和回补库存正确，已发货装车禁止删除                                      |
| T6   | 销售链写入                     | 发货、结算、收款、应开发票                                                                                                   | 子线程 A              | 等 T5                            | 发货明细、结算金额、收款状态、开票汇总与网站一致                                |
| T7   | 采购链与财务写入               | 进货单、应付、付款、应收发票、利润费用                                                                                       | 子线程 B/C            | 等 T5/T6                         | 应付/已付/收票/利润四处对账一致，不改利润公式                                   |
| T8   | 最终切换与网站只读化           | 多账号灰度、异常回退、网站入口收口、经营系统全链路操作闭环                                                                   | 总线程                | 等 T1-T7                         | 经营系统完整可用后，再讨论网站经营写入只读化                                    |

## 验收用例清单

- 合同确认后创建留货，留货数量小于、等于、超过合同剩余量分别验证。
- 留货保存后建库存；同合同同规格补差留货验证库存合并。
- 库存编辑、规格转换、撤销转换、撤销入库按现有限制执行。
- 库存生成装车后扣减；编辑装车数量后差额扣减/回补；撤销装车后库存回补。
- 已生成发货单的装车单禁止撤销。
- 装车生成发货后，发货明细、司机、车牌、收货信息与网站一致。
- 发货生成结算后，结算明细默认继承发货重量，合同单价不变。
- 结算草稿保存、提交确认、抹零确认、撤销抹零、预收抵扣与网站一致。
- 录入销售收款后结算状态从未收款变部分/已收；冲销或删除后状态回退。
- 装车转进货要求同供应商、同合同；重复生成同一库存拒绝。
- 进货确认后应付节点点亮；非草稿删除被拒绝。
- 采购付款只有 `POSTED` 计入已付；非 `POSTED` 不误判付款完成。
- 含税或需票采购付款后进入应收发票，不含税进货不进入。
- 开票/收票同账号重复发票号拒绝，跨账号同名供应商不串账。
- 客户账单只统计 `SETTLED` 结算单，供应商账单只统计有效进货单。
- 利润在网站利润页、经营系统利润页、客户账单、交易看板四处一致。
- 经营系统灰度账号切到 `MANAGEMENT` 后可写；`WEBSITE/FROZEN` 状态下所有迁移节点写入被拒绝。
- 流程看板每个节点状态、入口、当前节点、高亮和跳转与网站合同详情一致。

## 留货写入生产灰度验收步骤

- 前置只读基线：选择灰度账号和已确认且未履约的测试合同，记录 `websiteUserId`、`contractId`、`contractNo`、合同 `version`，先运行 `npm run test:management-chain-reconcile -- --contractId=<合同ID> --websiteUserId=<账号ID>`；必须 `mismatch=0`，且 `mainChain.holdOrders`、`flow.nodes`、`recordCounts.byChain`、`customerBilling.contract`、`supplierBilling.contractPurchases`、`finance.profitSummary` 为 `match`。
- 命令隔离库复核：生产灰度前运行 `npm run test:hold-order-commands`；必须返回 `ok=true`，`processingCount=0`，并覆盖 CREATE/UPDATE/VOID/DELETE、幂等、版本冲突、FROZEN 拒绝、超量拒绝和下游限制。
- 写入权切换：灰度账号按 `WEBSITE -> FROZEN -> MANAGEMENT` 切换；`FROZEN` 阶段先从经营系统留货入口尝试一次写入，预期被拒绝且不产生留货记录；随后切到 `MANAGEMENT`。
- 经营系统创建留货：只创建一笔最小测试留货，数量小于合同剩余量，使用唯一 `operationId` 和当前 `expectedVersion`；成功标准为返回留货单 ID、合同版本递增、审计记录存在，经营系统页面可看到留货。
- 创建后只读复核：立即运行 `npm run test:management-chain-reconcile -- --contractId=<合同ID> --websiteUserId=<账号ID>`；必须 `mismatch=0`，`recordCounts.byChain.mainChain.holdOrders` 比基线增加 1，`mainChain.holdOrders` 出现新留货，`flow.nodes` 中 `hold` 节点点亮或进入实际路径；`customerBilling.contract`、`supplierBilling.contractPurchases`、`finance.profitSummary` 仍为 `match`，金额/利润不因留货误变。
- 幂等复核：用相同 `operationId` 重放创建请求；预期返回同一命令结果，不新增第二张留货单；再次运行只读对账，`holdOrders` 数量不变且 `mismatch=0`。
- 超量与版本冲突复核：用超过合同剩余量的数量创建，预期拒绝且不新增留货；用旧 `expectedVersion` 创建或更新，预期版本冲突拒绝；每次失败后运行只读对账，`recordCounts.byChain` 不应变化。
- 回退切换：验证完成后按 `MANAGEMENT -> FROZEN -> WEBSITE` 回退；`FROZEN` 阶段经营系统留货写入必须拒绝，回到 `WEBSITE` 后经营系统写入继续拒绝，网站原留货链路保持可维护。
- 回退后最终复核：运行 `npm run test:management-chain-reconcile -- --contractId=<合同ID> --websiteUserId=<账号ID>`；必须 `mismatch=0`，留货记录仍可读，账单/利润仍不误改。

### 灰度失败回退标准

- 切换失败：停在当前状态，不继续写入；若已进入 `FROZEN`，回到 `WEBSITE` 后再复核只读对账。
- 创建失败且未生成留货：保持或回退到 `WEBSITE`，记录错误码和请求参数，只读对账必须 `recordCounts` 不变。
- 创建成功但对账失败：立即切 `FROZEN` 阻断继续写入，保留现场；只允许做只读排查，不做库存/装车/财务写入。
- 幂等/超量/版本冲突任一保护失败：立即切 `FROZEN -> WEBSITE`，该账号不开放留货写入。
- 账单或利润发生非预期变化：立即切 `FROZEN -> WEBSITE`，不得继续灰度；需对比 `customerBilling.contract`、`supplierBilling.contractPurchases`、`finance.profitSummary` 输出定位。

## 节点迁移标准

- 每个节点必须先列出现有网站能力、读接口、写命令、状态变更、删除/撤销限制、金额和重量口径。
- 每个节点必须支持只读查询、创建/保存/确认或撤销命令、审计记录、幂等保护和版本冲突保护。
- 涉及库存、收付款、发票、利润的节点必须有数据一致性验收，不能只看页面能点。
- 涉及 PDF、复制文案、移动端固定操作栏、下一步弹窗的功能，必须在迁移清单中单独验收。
- 节点通过灰度后才能扩大账号范围；全链路通过后才能讨论网站只读化。

## 已完成

- 已完成经营系统内部签名、只读合同接口、合同流程链只读接口、交易看板/账单只读接口。
- 已完成合同写入基础表、写入控制、命令幂等、合同变更审计和切换审计。
- 已完成合同创建、保存草稿、确认合同三类经营系统命令。
- 2026-06-30 已用 `182****0216` 生产账号完成合同写入灰度验收并回退 `WEBSITE/version 8`。
- 已创建只读探索线程 A/B/C，分别盘点销售链、采购库存链、财务利润链。
- 已合并三个探索线程结果，形成第一版迁移矩阵、并行开发策略和验收用例清单。
- 第一批并行任务已完成主链只读承接：新增合同维度留货、库存、装车列表只读接口，以及留货/库存/装车详情只读接口。
- 第一批并行任务已完成销售链只读承接：新增 `GET /api/internal/management/v1/sales-chain`，支持发货、结算、收款、销售发票只读查询。
- 第一批并行任务已完成只读对账脚本：新增 `npm run test:management-chain-reconcile`，可按合同或网站账号输出合同、流程、账单对账 JSON。
- 已修正销售链只读接口在传入 `contractId` 时对销售发票记录做精确过滤，避免客户级发票聚合影响合同级验收。
- 已验证 `npm run type-check`、`npm run sisyphus:check` 和 `npm run test:management-chain-reconcile -- --contractId=33 --websiteUserId=2` 通过。
- 子线程 A 已完成首批留货写入命令：新增内部 API `/api/internal/management/v1/hold-order-commands/{create,update,void,delete}`，复用网站 `src/lib/hold-orders.ts` 创建/编辑/作废/删除逻辑，并用既有写入控制、`operationId` 幂等、`expectedVersion` 冲突保护和 `contract_change_audits` 审计。
- 子线程 A 已按总线程复核意见修正事务边界：`executeHoldOrderCommand` 的 command 创建、留货业务写入、审计、command 成功更新在同一个 `prisma.$transaction` 内完成；`src/lib/hold-orders.ts` 写入函数支持可选 executor 注入，网站原调用默认仍使用 `prisma`。
- 子线程 A 已扩展 `npm run test:hold-order-commands` 隔离库冒烟，覆盖 CREATE/UPDATE/VOID/DELETE 正常写入、重复 `operationId` 幂等、版本冲突、FROZEN 拒绝、CREATE 超量拒绝，以及已发货关联装车导致 DELETE 被现有外键规则拒绝。
- 总线程已完成子线程 A 返工验收：`npm run type-check`、`npm run sisyphus:check`、`npm run test:hold-order-commands` 和合同链只读对账均通过；留货写入代码达到进入灰度验证的标准。
- 子线程 B 已完成库存/装车写入预研，详见 `plans/management-inventory-loading-write-prestudy.md`；本阶段未落库存/装车写入，只补库存详情和装车详情只读对账。
- 子线程 D 已增强 `npm run test:management-chain-reconcile`：输出合同、流程、主链、销售链、客户账单、供应商账单、利润字段覆盖；补充留货写入开放前/后验收清单和库存/装车、发货/结算、收付款/发票、利润验收矩阵。
- 子线程 D 验证结果：`npm run type-check` 通过，`npm run sisyphus:check` 通过，`npm run test:management-chain-reconcile` 对合同 `33` 输出 `match=17`、`mismatch=0`、`pending=2`。
- 子线程 D 开放建议：M2/M3/M5 只读基线可用；留货写入不能仅凭只读对账开放，仍需完成创建、超量拒绝、幂等、版本冲突、切换拒绝、状态点亮和回退验收。两个已知 pending 为经营系统页面跳转需人工/前端验收、采购链 M4 明细接口未迁移。
- 留货写入代码验收通过后，已继续分发经营系统调用入口和灰度验收准备：子线程 C 负责经营系统留货命令客户端、同源 API 和最小灰度入口；子线程 D 负责生产灰度验收步骤和只读复核命令。
- 子线程 D 已复核当前脚本：`npm run test:hold-order-commands` 返回 `ok=true`，`commandCount=7`，`auditCount=7`，`processingCount=0`；`npm run test:management-chain-reconcile -- --contractId=33 --websiteUserId=2` 返回 `match=17`、`mismatch=0`、`pending=2`。现有对账脚本已覆盖留货创建后的只读复核点，无需新增脚本参数。
- 总线程已完成 C/D 复验：D 通过；C 修正后通过。经营系统同源 API 保留页面入参 `contractId`，转发网站前映射为 `contractOrderId`；返回解析兼容网站命令结果中的 `contractOrderId`、`writeControlVersion`、`holdOrder` 和 `ACTIVE/VOID/DELETED` 状态。C 工作树验证 `npm run typecheck` 通过，`npm test` 57 项通过；`npm run build` 编译和 TypeScript 阶段通过，页面数据收集因本地缺少经营系统环境变量被阻断。
- 总线程已完成 T1 验收：C 新增 `ContractFlowReadOnlyPanel`，在经营系统合同详情页以固定 13 节点顺序展示合同链；合同、收款、结算等可用结构化摘要展示只读详情，其余节点基于流程节点 `entityId/metaText/hint` 可点开摘要详情，无数据节点显示禁用/待生成。C 工作树 `npm run typecheck` 通过，`npm test` 57 项通过，`npm run build` 编译和 TypeScript 阶段通过，页面数据收集仍因本地缺少经营系统环境变量被阻断。
- T2 前置检查已通过：网站主仓库 `npm run type-check` 通过，`npm run test:hold-order-commands` 返回 `ok=true`、`commandCount=7`、`auditCount=7`、`processingCount=0`；`npm run test:management-chain-reconcile -- --contractId=33 --websiteUserId=2` 返回 `match=17`、`mismatch=0`、`pending=2`。
- T2 留货创建生产灰度已通过：账号 `2`、合同 `33` 按 `WEBSITE/version 12 -> FROZEN/version 13 -> MANAGEMENT/version 14 -> FROZEN/version 15 -> WEBSITE/version 16` 完整切换并回退；`FROZEN` 和回退 `WEBSITE` 状态下经营系统创建留货均被拒绝。
- T2 生成生产灰度留货单 `#63`，明细 `#122`，数量 `0.001` 吨，合同明细 key `contract-item-119`；幂等重放返回同一留货单，超量创建被拒绝，旧版本创建被拒绝；命令 `#9` 成功，合同审计从 3 条增至 4 条。
- T2 创建后只读对账通过：`npm run test:management-chain-reconcile -- --contractId=33 --websiteUserId=2` 返回 `match=17`、`mismatch=0`、`pending=2`；`flow.nodes.hold` 点亮为 `completed/entityId=63`，`recordCounts.byChain.mainChain.holdOrders=1`，客户账单、供应商账单和利润仍为 `match`。
- T3 代码验收通过：C 新增经营系统留货只读详情客户端、合同详情页留货详情展示、留货编辑/作废/删除页面入口，继续复用 `/api/hold-order-commands` 同源 API；`npm run typecheck` 通过，`npm test` 57 项通过，`npm run build` 编译和 TypeScript 阶段通过，页面数据收集仍因本地缺少经营系统环境变量被阻断。为保留生产留货 `#63` 给 T4 库存入库使用，暂不在该留货上执行作废/删除生产灰度。
- T4 库存第一批命令 API 已实现并通过本地验收：新增 `/api/internal/management/v1/inventory-commands/{create-from-hold,update,delete,convert,revert-conversion}`，复用 `src/lib/inventory.ts` 业务函数，命令层覆盖 `operationId` 幂等、`expectedVersion` 写入权版本校验、`MANAGEMENT` 所有者校验、命令审计和统一错误码。
- T4 新增隔离库脚本 `npm run test:inventory-commands`，覆盖留货入库、重复 `operationId`、`FROZEN/WEBSITE` 拒绝、版本冲突、已装车/已生成进货单删除限制、规格转换和撤销转换；脚本返回 `ok=true`、`commandCount=8`、`auditCount=8`、`processingCount=0`。
- T4 验证结果：`npm run type-check` 通过，`npm run sisyphus:check` 通过，`npm run test:management-chain-reconcile -- --contractId=33 --websiteUserId=2` 返回 `match=17`、`mismatch=0`、`pending=2`。
- 总线程复验结果：`npm run type-check`、`npm run sisyphus:check`、`npm run test:inventory-commands`、`npm run test:hold-order-commands` 和合同 `33` 只读对账均通过。
- T4 生产灰度通过：账号 `2`、合同 `33`、留货单 `#63` 已执行留货入库，生成库存 `#75`，批次 `H63-I122`，数量/重量 `0.001` 吨；写入权按 `WEBSITE/version 16 -> FROZEN/version 17 -> MANAGEMENT/version 18 -> FROZEN/version 19 -> WEBSITE/version 20` 完整回退。
- T4 灰度后总线程复验通过：`npm run test:management-chain-reconcile -- --contractId=33 --websiteUserId=2` 返回 `match=17`、`mismatch=0`、`pending=2`；`flow.nodes.inventory=completed/entityId=75`，`mainChain.inventories=1`，销售链、采购链和财务链空链路保持匹配。
- 子线程 F 经营系统页面承接完成：经营系统 `/contracts/33` 已接入库存节点面板，支持库存详情、转换记录、关联装车单、进货单引用展示；写入入口仅转发网站库存命令 API，非 `MANAGEMENT`、`expectedVersion` 缺失或版本冲突后禁用写入。F 验证 `npm run typecheck`、`npm test`、`npm run build` 均通过，且未执行生产写入。

## 下一步

- T5 可以开始分配装车写入第一批；顺序为库存来源装车、装车编辑、装车删除，不得绕过库存扣减/回补限制。
- T5 默认只开放库存来源装车；合同/留货直装作为旁路能力暂不开放，除非总线程另行确认其不会绕过库存可用量控制。
- T5 生产灰度优先使用合同 `33` 的库存 `#75` 做最小装车，执行前必须确认写入权从 `WEBSITE/version 20` 受控切换到 `MANAGEMENT`，执行后回退到 `WEBSITE`。
- 子线程 G 已完成 T5 装车命令实现并在其工作树验收通过：`npm run type-check`、`npm run sisyphus:check`、`npm run test:loading-order-commands` 和合同 `33` 只读对账均通过；隔离库脚本返回 `ok=true`、`commandCount=5`、`auditCount=5`、`processingCount=0`。总线程复验确认未写生产，合同 `33` 库存 `#75` 仍未装车。
- T5 装车命令已合入主工作区并复验通过：`npm run type-check`、`npm run sisyphus:check`、`npm run test:loading-order-commands`、`npm run test:management-chain-reconcile -- --contractId=33 --websiteUserId=2` 均通过；隔离库脚本中的外键错误日志为“已发货装车拒删”预期用例，最终断言通过。
- 总线程后续开放任一节点前，先运行 `npm run test:management-chain-reconcile -- --contractId=<合同ID> --websiteUserId=<账号ID>`，确认相关链路 `mismatch=0`；涉及写入的场景另走显式 `--allow-write` 或人工灰度验收，不复用只读脚本写生产数据。

## 风险与禁止项

- 不修改收藏 key 及其生成逻辑。
- 不新增或分散理论重量公式，不改变统一重量模块口径。
- 不改变价格、税务、应收应付、利润和金额聚合口径。
- 不重命名数据库字段或 Prisma 模型，除非用户明确确认并走人工 DDL。
- 不改变合同链节点顺序、状态判断、单据跳转、生成入口、删除/撤销限制和合同关联关系。
- 不让网站和经营系统同时拥有同一账号同一节点的写入权。
- 不在经营系统能力未完整覆盖前下线网站原合同链页面、API、PDF 或历史附件访问。
